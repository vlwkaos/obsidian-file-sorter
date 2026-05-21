import { Notice, Plugin, TFile } from 'obsidian';
import { FileSorter } from './sorter';
import { FileSorterSettingTab } from './settings';
import { DEFAULT_SETTINGS, FileSorterSettings } from './types';

export default class FileSorterPlugin extends Plugin {
	settings: FileSorterSettings;
	private sorter: FileSorter;
	/** File the user was last looking at — used to detect "blur". */
	private lastFile: TFile | null = null;
	/** Re-entrancy guard: a move emits events that could re-trigger a sort. */
	private sorting = false;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.sorter = new FileSorter(this.app, this.settings);
		this.addSettingTab(new FileSorterSettingTab(this.app, this));

		// Wire vault events only once layout is ready. At startup Obsidian
		// emits a 'create' event for every existing file; registering before
		// layoutReady would sort the whole vault on each launch.
		this.app.workspace.onLayoutReady(() => {
			this.lastFile = this.app.workspace.getActiveFile();

			this.registerEvent(
				this.app.vault.on('create', (file) => {
					if (this.settings.sortOnCreate && file instanceof TFile) {
						void this.runSort(file);
					}
				}),
			);

			// "On blur": when the active pane changes, sort the file just
			// left behind — it has content and is no longer being edited.
			this.registerEvent(
				this.app.workspace.on('active-leaf-change', () => {
					const current = this.app.workspace.getActiveFile();
					const left = this.lastFile;
					this.lastFile = current;
					if (this.settings.sortOnBlur && left && left !== current) {
						void this.runSort(left);
					}
				}),
			);
		});

		this.addCommand({
			id: 'sort-active-file',
			name: 'Sort active file',
			callback: () => {
				const file = this.app.workspace.getActiveFile();
				if (file) void this.runSort(file, true);
				else new Notice('File Sorter: no active file');
			},
		});

		this.addCommand({
			id: 'sort-vault',
			name: 'Sort entire vault',
			callback: () => void this.sortVault(),
		});
	}

	/** Sort a single file, guarding against re-entrancy from move-induced events. */
	private async runSort(file: TFile, verbose = false): Promise<void> {
		if (this.sorting) return;
		this.sorting = true;
		try {
			const result = await this.sorter.sortFile(file);
			if (result.moved) {
				if (this.settings.showNotice) {
					new Notice(`File Sorter: ${result.from} → ${result.to}`);
				}
			} else if (verbose) {
				new Notice(`File Sorter: ${result.reason ?? 'no matching rule'}`);
			}
		} catch (error) {
			console.error('File Sorter: failed to sort', file.path, error);
			if (verbose) new Notice('File Sorter: sort failed (see console)');
		} finally {
			this.sorting = false;
		}
	}

	/** Evaluate every file in the vault against the rules. */
	private async sortVault(): Promise<void> {
		// getFiles() is a snapshot, so moving files mid-iteration is safe.
		const files = this.app.vault.getFiles();
		let moved = 0;
		for (const file of files) {
			try {
				const result = await this.sorter.sortFile(file);
				if (result.moved) moved += 1;
			} catch (error) {
				console.error('File Sorter: failed to sort', file.path, error);
			}
		}
		new Notice(`File Sorter: scanned ${files.length} file(s), moved ${moved}`);
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
