const modulename = 'Database';
import fsp from 'node:fs/promises';
import lodash, { type ExpChain } from 'lodash';
import { Low, Adapter } from 'lowdb';
import { TextFile } from 'lowdb/node';
import { txDevEnv, txEnv } from '@core/globalData';
import { DatabaseDataType } from './databaseTypes.js';
import migrations from './migrations.js';
import consoleFactory from '@lib/console.js';
import fatalError from '@lib/fatalError.js';
import { TimeCounter } from '@modules/Metrics/statsUtils.js';
import { DATABASE_VERSION, defaultDatabase } from './consts';
const console = consoleFactory(modulename);

//Consts & helpers
export { DATABASE_VERSION, defaultDatabase };

export enum SavePriority {
    STANDBY,
    LOW,
    MEDIUM,
    HIGH,
}

const SAVE_CONFIG = {
    [SavePriority.STANDBY]: {
        name: 'standby',
        interval: 5 * 60 * 1000,
    },
    [SavePriority.LOW]: {
        name: 'low',
        interval: 60 * 1000,
    },
    [SavePriority.MEDIUM]: {
        name: 'medium',
        interval: 30 * 1000,
    },
    [SavePriority.HIGH]: {
        name: 'high',
        interval: 15 * 1000,
    },
} as Record<SavePriority, { interval: number; name: string }>;

//Reimplementing the adapter to minify json onm prod builds
class JSONFile<T> implements Adapter<T> {
    private readonly adapter: TextFile;
    private readonly serializer: Function;
    public fileSize: number = 0;

    constructor(filename: string) {
        this.adapter = new TextFile(filename);
        this.serializer = txDevEnv.ENABLED ? (obj: any) => JSON.stringify(obj, null, 4) : JSON.stringify;
    }

    async read(): Promise<T | null> {
        const data = await this.adapter.read();
        if (data === null) {
            return null;
        } else {
            return JSON.parse(data) as T;
        }
    }

    write(obj: T): Promise<void> {
        const serialized = this.serializer(obj);
        this.fileSize = serialized.length;
        return this.adapter.write(serialized);
    }
}

// Extend Low class with a new `chain` field
//NOTE: lodash-es doesn't have ExpChain exported, so we need it from the original lodash
class LowWithLodash<T> extends Low<T> {
    chain: ExpChain<this['data']> = lodash.chain(this).get('data');
}
export type DatabaseObjectType = LowWithLodash<DatabaseDataType>;

export class DbInstance {
    readonly dbPath: string;
    readonly backupPath: string;
    obj: DatabaseObjectType | undefined = undefined;
    #writePending: SavePriority = SavePriority.STANDBY;
    #writeBatchDepth = 0;
    #isWriting = false;
    #deferredWritePriority: SavePriority | null = null;
    lastWrite: number = 0;
    isReady: boolean = false;
    readonly #readyPromise: Promise<void>;
    #resolveReady!: () => void;

    /**
     * Returns a promise that resolves when the database is ready
     */
    whenReady(): Promise<void> {
        return this.#readyPromise;
    }

    constructor() {
        this.#readyPromise = new Promise<void>((resolve) => {
            this.#resolveReady = resolve;
        });
        this.dbPath = txEnv.profileSubPath('data', 'playersDB.json');
        this.backupPath = txEnv.profileSubPath('data', 'playersDB.backup.json');

        //Start database instance
        this.setupDatabase();

        //Cron functions
        setInterval(() => {
            this.checkWriteNeeded();
        }, SAVE_CONFIG[SavePriority.HIGH].interval);
        setInterval(() => {
            this.backupDatabase();
        }, SAVE_CONFIG[SavePriority.STANDBY].interval);
    }

    /**
     * Start lowdb instance and set defaults
     */
    async setupDatabase() {
        //Tries to load the database
        let dbo;
        try {
            const adapterAsync = new JSONFile<DatabaseDataType>(this.dbPath);
            dbo = new LowWithLodash(adapterAsync, defaultDatabase);
            await dbo.read();
        } catch (errorMain) {
            const errTitle = 'Your sxPanel player/actions database could not be loaded.';
            try {
                await fsp.copyFile(this.backupPath, this.dbPath);
                const adapterAsync = new JSONFile<DatabaseDataType>(this.dbPath);
                dbo = new LowWithLodash(adapterAsync, defaultDatabase);
                await dbo.read();
                console.warn(errTitle);
                console.warn('The database file was restored with the automatic backup file.');
                console.warn('A five minute rollback is expected.');
            } catch (errorBackup) {
                fatalError.Database(0, [
                    errTitle,
                    'It was also not possible to load the automatic backup file.',
                    ['Main error', emsg(errorMain)],
                    ['Backup error', emsg(errorBackup)],
                    ['Database path', this.dbPath],
                    'If there is a file in that location, you may try to delete or restore it manually.',
                ]);
            }
        }

        //Setting up loaded database
        try {
            //Need to write the database, in case it is new
            await dbo.write();

            //Need to chain after setting defaults
            dbo.chain = lodash.chain(dbo.data);

            //If old database
            if (dbo.data.version !== DATABASE_VERSION) {
                await this.backupDatabase(txEnv.profileSubPath('data', `playersDB.backup.v${dbo.data.version}.json`));
                this.obj = await migrations(dbo);
            } else {
                this.obj = dbo;
            }

            //Checking basic structure integrity
            if (
                !Array.isArray(this.obj!.data.actions) ||
                !Array.isArray(this.obj!.data.players) ||
                !Array.isArray(this.obj!.data.whitelistEntries) ||
                !Array.isArray(this.obj!.data.whitelistApplications) ||
                !Array.isArray(this.obj!.data.whitelistEvents) ||
                !Array.isArray(this.obj!.data.botCommandEvents)
            ) {
                fatalError.Database(2, [
                    'Your sxPanel player/actions database is corrupted!',
                    'It is missing one of the required arrays (players, actions, whitelistEntries, whitelistApplications, whitelistEvents, botCommandEvents).',
                    'If you modified the database file manually, you may try to restore it from the automatic backup file.',
                    ['Database path', this.dbPath],
                ]);
            }

            //Ensure reports array exists for databases created before the reports feature
            if (!Array.isArray(this.obj!.data.reports)) {
                this.obj!.data.reports = [];
            }

            if (!Array.isArray(this.obj!.data.botCommandEvents)) {
                this.obj!.data.botCommandEvents = [];
            }

            this.lastWrite = Date.now();
            this.isReady = true;
            this.#resolveReady();
        } catch (error) {
            fatalError.Database(1, 'Failed to setup database object.', error);
        }
    }

    /**
     * Writes the database to the disk if pending.
     */
    public async handleShutdown(): Promise<void> {
        if (this.#writePending !== SavePriority.STANDBY) {
            await this.writeDatabase();
        }
    }

    /**
     * Creates a copy of the database file
     */
    async backupDatabase(targetPath?: string) {
        try {
            await fsp.copyFile(this.dbPath, targetPath ?? this.backupPath);
            // console.verbose.debug('Database file backed up.');
        } catch (error) {
            console.error(`Failed to backup database file '${this.dbPath}'`);
            console.verbose.dir(error);
        }
    }

    /**
     * Coalesce writeFlag calls until {@link endWriteBatch} (e.g. global playtime tick).
     */
    beginWriteBatch() {
        this.#writeBatchDepth++;
    }

    /**
     * Ends a write batch and applies a single deferred writeFlag if any writes occurred.
     */
    endWriteBatch() {
        if (this.#writeBatchDepth === 0) return;
        this.#writeBatchDepth--;
        if (this.#writeBatchDepth !== 0 || this.#deferredWritePriority === null) return;
        const deferred = this.#deferredWritePriority;
        this.#deferredWritePriority = null;
        this.writeFlag(deferred);
    }

    /**
     * Set write pending flag
     */
    writeFlag(flag = SavePriority.MEDIUM) {
        if (flag < SavePriority.LOW || flag > SavePriority.HIGH) {
            throw new Error('unknown priority flag!');
        }
        if (this.#writeBatchDepth > 0) {
            if (this.#deferredWritePriority === null || flag > this.#deferredWritePriority) {
                this.#deferredWritePriority = flag;
            }
            return;
        }
        if (flag > this.#writePending) {
            const flagName = SAVE_CONFIG[flag].name;
            console.verbose.debug(`writeFlag > ${flagName}`);
            this.#writePending = flag;
        }
    }

    /**
     * Checks if it's time to write the database to disk, taking in consideration the priority flag
     */
    private async checkWriteNeeded() {
        //Check if the database is ready
        if (!this.obj) return;
        //Don't start a second write while a slow one is still running
        if (this.#isWriting) return;

        const timeStart = Date.now();
        const sinceLastWrite = timeStart - this.lastWrite;

        if (this.#writePending === SavePriority.HIGH || sinceLastWrite > SAVE_CONFIG[this.#writePending].interval) {
            const writeTime = new TimeCounter();
            const saved = await this.writeDatabase();
            //Keep the pending flag set on failure so the next tick retries
            if (!saved) return;
            const timeElapsed = writeTime.stop();
            this.#writePending = SavePriority.STANDBY;
            this.lastWrite = timeStart;
            // console.verbose.debug(`DB file saved, took ${timeElapsed.milliseconds}ms.`);
            txManager.txRuntime.databaseSaveTime.count(timeElapsed.milliseconds);
        }
    }

    /**
     * Writes the database to the disk NOW
     * NOTE: separate function so it can also be called by the shutdown handler
     * @returns true if the write succeeded
     */
    private async writeDatabase(): Promise<boolean> {
        if (!this.obj) return false;
        this.#isWriting = true;
        try {
            await this.obj.write();
            return true;
        } catch (error) {
            console.error(`Failed to save players database with error: ${emsg(error)}`);
            console.verbose.dir(error);
            return false;
        } finally {
            this.#isWriting = false;
        }
    }
}
