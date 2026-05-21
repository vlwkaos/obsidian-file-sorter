import { App, PluginSettingTab, Setting, TextComponent } from 'obsidian';
// Type-only import: avoids a runtime circular dependency with main.ts.
import type FileSorterPlugin from './main';
import { MatchTarget, MatchType, newRule, newRuleset, Rule, Ruleset } from './types';

export class FileSorterSettingTab extends PluginSettingTab {
	private plugin: FileSorterPlugin;

	constructor(app: App, plugin: FileSorterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	private commit(): Promise<void> {
		return this.plugin.saveSettings();
	}

	/** Move an array item by `delta` slots, clamped to bounds. */
	private move<T>(arr: T[], index: number, delta: number): void {
		const next = index + delta;
		if (next < 0 || next >= arr.length) return;
		const [item] = arr.splice(index, 1);
		arr.splice(next, 0, item);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		// ── Triggers ────────────────────────────────────────────────
		new Setting(containerEl).setName('Triggers').setHeading();

		new Setting(containerEl)
			.setName('Sort on create')
			.setDesc('Sort a file as soon as it is created. New files are empty, so only filename rules can match here.')
			.addToggle((t) =>
				t.setValue(this.plugin.settings.sortOnCreate).onChange(async (v) => {
					this.plugin.settings.sortOnCreate = v;
					await this.commit();
				}),
			);

		new Setting(containerEl)
			.setName('Sort on blur')
			.setDesc('Sort a file when you navigate away from it. Best for content rules — the file has text and is no longer being edited.')
			.addToggle((t) =>
				t.setValue(this.plugin.settings.sortOnBlur).onChange(async (v) => {
					this.plugin.settings.sortOnBlur = v;
					await this.commit();
				}),
			);

		new Setting(containerEl)
			.setName('Show notice on move')
			.setDesc('Display a notification each time a file is moved.')
			.addToggle((t) =>
				t.setValue(this.plugin.settings.showNotice).onChange(async (v) => {
					this.plugin.settings.showNotice = v;
					await this.commit();
				}),
			);

		new Setting(containerEl)
			.setName('Content scan limit')
			.setDesc('Maximum characters read from each file when evaluating content rules.')
			.addText((t) =>
				t.setValue(String(this.plugin.settings.contentScanLimit)).onChange(async (v) => {
					const n = Number(v);
					if (Number.isFinite(n) && n > 0) {
						this.plugin.settings.contentScanLimit = Math.floor(n);
						await this.commit();
					}
				}),
			);

		// ── Rulesets ────────────────────────────────────────────────
		new Setting(containerEl).setName('Rulesets').setHeading();

		if (this.plugin.settings.rulesets.length === 0) {
			containerEl.createEl('p', {
				text: 'No rulesets yet. Add one to start sorting.',
				cls: 'file-sorter-empty',
			});
		}

		this.plugin.settings.rulesets.forEach((ruleset, index) => {
			this.renderRuleset(containerEl, ruleset, index);
		});

		new Setting(containerEl).setClass('file-sorter-section-add').addButton((b) =>
			b
				.setButtonText('+ Add ruleset')
				.setCta()
				.onClick(async () => {
					this.plugin.settings.rulesets.push(newRuleset());
					await this.commit();
					this.display();
				}),
		);
	}

	private renderRuleset(parent: HTMLElement, ruleset: Ruleset, index: number): void {
		const box = parent.createDiv({ cls: 'file-sorter-ruleset' });
		if (!ruleset.enabled) box.addClass('file-sorter-ruleset-disabled');

		const rulesets = this.plugin.settings.rulesets;
		new Setting(box)
			.setName('Ruleset')
			.addText((t) =>
				t
					.setPlaceholder('Ruleset name')
					.setValue(ruleset.name)
					.onChange(async (v) => {
						ruleset.name = v;
						await this.commit();
					}),
			)
			.addToggle((t) =>
				t
					.setTooltip('Enable / disable this ruleset')
					.setValue(ruleset.enabled)
					.onChange(async (v) => {
						ruleset.enabled = v;
						await this.commit();
						this.display();
					}),
			)
			.addExtraButton((b) =>
				b
					.setIcon('arrow-up')
					.setTooltip('Move up')
					.setDisabled(index === 0)
					.onClick(async () => {
						this.move(rulesets, index, -1);
						await this.commit();
						this.display();
					}),
			)
			.addExtraButton((b) =>
				b
					.setIcon('arrow-down')
					.setTooltip('Move down')
					.setDisabled(index === rulesets.length - 1)
					.onClick(async () => {
						this.move(rulesets, index, 1);
						await this.commit();
						this.display();
					}),
			)
			.addExtraButton((b) =>
				b
					.setIcon('trash')
					.setTooltip('Delete ruleset')
					.onClick(async () => {
						rulesets.splice(index, 1);
						await this.commit();
						this.display();
					}),
			);

		if (ruleset.rules.length === 0) {
			box.createEl('p', { text: 'No rules in this ruleset.', cls: 'file-sorter-empty' });
		}

		ruleset.rules.forEach((rule, ruleIndex) => {
			this.renderRule(box, ruleset, rule, ruleIndex);
		});

		new Setting(box).addButton((b) =>
			b.setButtonText('+ Add rule').onClick(async () => {
				ruleset.rules.push(newRule());
				await this.commit();
				this.display();
			}),
		);
	}

	private renderRule(parent: HTMLElement, ruleset: Ruleset, rule: Rule, index: number): void {
		const box = parent.createDiv({ cls: 'file-sorter-rule' });
		if (!rule.enabled) box.addClass('file-sorter-rule-disabled');

		// Row: name, enable, reorder, delete.
		new Setting(box)
			.setName('Rule')
			.addText((t) =>
				t
					.setPlaceholder('Rule name')
					.setValue(rule.name)
					.onChange(async (v) => {
						rule.name = v;
						await this.commit();
					}),
			)
			.addToggle((t) =>
				t
					.setTooltip('Enable / disable this rule')
					.setValue(rule.enabled)
					.onChange(async (v) => {
						rule.enabled = v;
						await this.commit();
						this.display();
					}),
			)
			.addExtraButton((b) =>
				b
					.setIcon('arrow-up')
					.setTooltip('Move up')
					.setDisabled(index === 0)
					.onClick(async () => {
						this.move(ruleset.rules, index, -1);
						await this.commit();
						this.display();
					}),
			)
			.addExtraButton((b) =>
				b
					.setIcon('arrow-down')
					.setTooltip('Move down')
					.setDisabled(index === ruleset.rules.length - 1)
					.onClick(async () => {
						this.move(ruleset.rules, index, 1);
						await this.commit();
						this.display();
					}),
			)
			.addExtraButton((b) =>
				b
					.setIcon('trash')
					.setTooltip('Delete rule')
					.onClick(async () => {
						ruleset.rules.splice(index, 1);
						await this.commit();
						this.display();
					}),
			);

		// Row: what to test, and how.
		new Setting(box)
			.setName('Match')
			.setDesc('What to test, and how to interpret the pattern.')
			.addDropdown((d) =>
				d
					.addOption('filename', 'Filename')
					.addOption('content', 'Content')
					.addOption('both', 'Filename or content')
					.setValue(rule.matchTarget)
					.onChange(async (v) => {
						rule.matchTarget = v as MatchTarget;
						await this.commit();
					}),
			)
			.addDropdown((d) =>
				d
					.addOption('literal', 'Contains word')
					.addOption('regex', 'Regex')
					.setValue(rule.matchType)
					.onChange(async (v) => {
						rule.matchType = v as MatchType;
						await this.commit();
						this.display();
					}),
			);

		// Holder declared before the Setting so the onChange closure can
		// reference it; it is assigned right after the Setting is built.
		let errorEl: HTMLElement;
		let patternInput: TextComponent | null = null;

		new Setting(box)
			.setName('Pattern')
			.setDesc(rule.matchType === 'regex' ? 'JavaScript regular expression.' : 'Word or phrase to look for.')
			.addText((t) => {
				patternInput = t;
				t
					.setPlaceholder(rule.matchType === 'regex' ? 'e.g. ^\\d{4}-' : 'e.g. invoice')
					.setValue(rule.pattern)
					.onChange(async (v) => {
						rule.pattern = v;
						this.validatePattern(rule, t, errorEl);
						await this.commit();
					});
			})
			.addToggle((t) =>
				t
					.setTooltip('Case sensitive')
					.setValue(rule.caseSensitive)
					.onChange(async (v) => {
						rule.caseSensitive = v;
						await this.commit();
					}),
			);

		errorEl = box.createEl('p', { cls: 'file-sorter-regex-error' });
		errorEl.hide();
		if (patternInput) this.validatePattern(rule, patternInput, errorEl);

		// Row: which extensions the rule applies to.
		new Setting(box)
			.setName('Extensions')
			.setDesc('Comma-separated, no dots. Default: md')
			.addText((t) =>
				t
					.setPlaceholder('md')
					.setValue(rule.extensions.join(', '))
					.onChange(async (v) => {
						rule.extensions = v
							.split(',')
							.map((e) => e.trim().replace(/^\./, '').toLowerCase())
							.filter(Boolean);
						await this.commit();
					}),
			);

		// Row: destination folder.
		new Setting(box)
			.setName('Move to folder')
			.setDesc('Vault-relative destination. Created if missing.')
			.addText((t) =>
				t
					.setPlaceholder('e.g. notes-local')
					.setValue(rule.targetFolder)
					.onChange(async (v) => {
						rule.targetFolder = v;
						await this.commit();
					}),
			);
	}

	/** Flag an invalid regex pattern inline; no-op for literal patterns. */
	private validatePattern(rule: Rule, input: TextComponent, errorEl: HTMLElement): void {
		if (rule.matchType !== 'regex' || !rule.pattern) {
			input.inputEl.removeClass('file-sorter-pattern-invalid');
			errorEl.hide();
			return;
		}
		try {
			new RegExp(rule.pattern);
			input.inputEl.removeClass('file-sorter-pattern-invalid');
			errorEl.hide();
		} catch (error) {
			input.inputEl.addClass('file-sorter-pattern-invalid');
			errorEl.setText(`Invalid regex: ${(error as Error).message}`);
			errorEl.show();
		}
	}
}
