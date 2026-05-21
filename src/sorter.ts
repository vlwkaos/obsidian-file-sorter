import { App, normalizePath, TFile, TFolder } from 'obsidian';
import { FileSorterSettings, Rule } from './types';

export interface SortResult {
	moved: boolean;
	from?: string;
	to?: string;
	/** Why a file was not moved. Undefined when simply no rule matched. */
	reason?: string;
}

/**
 * Matching + relocation engine.
 *
 * Holds a live reference to the plugin's settings object. The settings tab
 * mutates that object in place (never reassigns it), so the sorter always
 * evaluates against the current rules without needing to be rebuilt.
 */
export class FileSorter {
	constructor(private app: App, private settings: FileSorterSettings) {}

	/** Compile a rule's regex; return null on an invalid pattern. */
	private buildRegex(rule: Rule): RegExp | null {
		try {
			return new RegExp(rule.pattern, rule.caseSensitive ? '' : 'i');
		} catch {
			// Invalid regex — never throws at sort time, the rule is just inert.
			return null;
		}
	}

	/** Test one rule's pattern against a string (a filename or file content). */
	private testString(rule: Rule, text: string): boolean {
		if (rule.matchType === 'regex') {
			const regex = this.buildRegex(rule);
			return regex ? regex.test(text) : false;
		}
		const haystack = rule.caseSensitive ? text : text.toLowerCase();
		const needle = rule.caseSensitive ? rule.pattern : rule.pattern.toLowerCase();
		return haystack.includes(needle);
	}

	/** Does this file's extension fall under the rule's extension list? */
	private extensionMatches(file: TFile, rule: Rule): boolean {
		const exts = (rule.extensions.length ? rule.extensions : ['md']).map((e) =>
			e.toLowerCase().replace(/^\./, ''),
		);
		return exts.includes(file.extension.toLowerCase());
	}

	/**
	 * Walk every enabled ruleset/rule top-to-bottom; the first rule that
	 * matches wins. File content is read at most once, and only if a
	 * content rule actually needs it.
	 */
	async resolveTarget(file: TFile): Promise<{ folder: string; rule: Rule } | null> {
		let content: string | null = null;

		for (const ruleset of this.settings.rulesets) {
			if (!ruleset.enabled) continue;

			for (const rule of ruleset.rules) {
				if (!rule.enabled) continue;
				if (!rule.pattern) continue;
				if (!rule.targetFolder.trim()) continue;
				if (!this.extensionMatches(file, rule)) continue;

				const checkName = rule.matchTarget !== 'content';
				const checkContent = rule.matchTarget !== 'filename';

				let hit = checkName && this.testString(rule, file.basename);

				if (!hit && checkContent) {
					if (content === null) {
						const raw = await this.app.vault.cachedRead(file);
						content = raw.slice(0, this.settings.contentScanLimit);
					}
					hit = this.testString(rule, content);
				}

				if (hit) {
					return { folder: normalizePath(rule.targetFolder.trim()), rule };
				}
			}
		}
		return null;
	}

	/** Create `folder` and any missing parent folders. */
	private async ensureFolder(folder: string): Promise<void> {
		const segments = folder.split('/').filter(Boolean);
		let current = '';
		for (const segment of segments) {
			current = current ? `${current}/${segment}` : segment;
			const existing = this.app.vault.getAbstractFileByPath(current);
			if (existing instanceof TFolder) continue;
			if (existing) throw new Error(`cannot create folder, path is a file: ${current}`);
			try {
				await this.app.vault.createFolder(current);
			} catch {
				// Race: created concurrently between the check and here — fine.
			}
		}
	}

	/** Evaluate `file` against the rules and move it if one matches. */
	async sortFile(file: TFile): Promise<SortResult> {
		const resolved = await this.resolveTarget(file);
		if (!resolved) return { moved: false };

		const target = resolved.folder;
		const parentPath = file.parent ? file.parent.path : '';
		const currentFolder = parentPath === '/' ? '' : parentPath;
		if (currentFolder === target) {
			return { moved: false, reason: 'already in target folder' };
		}

		await this.ensureFolder(target);

		const destPath = normalizePath(`${target}/${file.name}`);
		// Never overwrite an existing file at the destination.
		if (this.app.vault.getAbstractFileByPath(destPath)) {
			return { moved: false, reason: `name collision at ${destPath}` };
		}

		const from = file.path;
		// renameFile (not vault.rename) so [[wikilinks]] are rewritten.
		await this.app.fileManager.renameFile(file, destPath);
		return { moved: true, from, to: destPath };
	}
}
