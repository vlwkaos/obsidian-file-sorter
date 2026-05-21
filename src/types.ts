// Data model for File Sorter. See README.md for the ruleset/rule overview.

/** What part of a file a rule inspects. */
export type MatchTarget = 'filename' | 'content' | 'both';

/** How a rule's pattern is interpreted. */
export type MatchType = 'literal' | 'regex';

/** A single match-and-move instruction. */
export interface Rule {
	id: string;
	name: string;
	enabled: boolean;
	matchTarget: MatchTarget;
	matchType: MatchType;
	/** Literal substring, or a JS regex source, depending on matchType. */
	pattern: string;
	caseSensitive: boolean;
	/** File extensions (no dot) the rule applies to. Empty → treated as ['md']. */
	extensions: string[];
	/** Vault-relative destination folder. */
	targetFolder: string;
}

/** A named, toggleable group of rules evaluated in order. */
export interface Ruleset {
	id: string;
	name: string;
	enabled: boolean;
	rules: Rule[];
}

export interface FileSorterSettings {
	rulesets: Ruleset[];
	/** Sort a file when it is created (filename rules only — new files are empty). */
	sortOnCreate: boolean;
	/** Sort a file when the user navigates away from it. */
	sortOnBlur: boolean;
	/** Max characters read per file when evaluating content rules. */
	contentScanLimit: number;
	/** Show a notice each time a file is moved. */
	showNotice: boolean;
}

export const DEFAULT_SETTINGS: FileSorterSettings = {
	rulesets: [],
	sortOnCreate: true,
	sortOnBlur: true,
	contentScanLimit: 50000,
	showNotice: true,
};

// Monotonic counter keeps ids unique even within the same millisecond.
let idCounter = 0;

function uid(prefix: string): string {
	idCounter += 1;
	return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function newRule(): Rule {
	return {
		id: uid('rule'),
		name: 'New rule',
		enabled: true,
		matchTarget: 'filename',
		matchType: 'literal',
		pattern: '',
		caseSensitive: false,
		extensions: ['md'],
		targetFolder: '',
	};
}

export function newRuleset(): Ruleset {
	return {
		id: uid('ruleset'),
		name: 'New ruleset',
		enabled: true,
		rules: [],
	};
}
