import type {
  FontKey,
  FontRef,
  Mapping,
  StyleSkipReason,
  StyleUpdateEntry,
  StyleUpdatePlan,
  StyleUpdateSkip,
  TextStyleInfo,
} from './contracts';
import { makeFontKey } from './fontKey';
import { targetFont } from './target';

/**
 * Pure style-level planner (P8-T1). Kept separate from node rewrites: updating
 * a local text style changes every linked node without touching its
 * `textStyleId`. Remote and library styles are always skipped.
 */

export interface PlanStyleUpdatesInput {
  styles: TextStyleInfo[];
  mappings: Mapping[];
  availableFonts: FontRef[];
  ignoredFontKeys?: FontKey[];
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function planStyleUpdates(input: PlanStyleUpdatesInput): StyleUpdatePlan {
  const targets = new Map<FontKey, FontRef>();
  for (const mapping of input.mappings) {
    // Text styles only support literal fonts; variable targets stay in Replace.
    const target = targetFont(mapping.to);
    if (target && !targets.has(mapping.fromKey)) targets.set(mapping.fromKey, target);
  }
  const ignored = new Set(input.ignoredFontKeys ?? []);
  const available = new Set(input.availableFonts.map(makeFontKey).filter((key) => !ignored.has(key)));

  const entries: StyleUpdateEntry[] = [];
  const skipped: StyleUpdateSkip[] = [];

  const sorted = [...input.styles].sort((a, b) => compareText(a.name, b.name) || compareText(a.id, b.id));

  for (const style of sorted) {
    const skip = (reason: StyleSkipReason): void => {
      skipped.push({ styleId: style.id, styleName: style.name, reason });
    };

    if (style.remote || style.isLibrary) {
      skip('remote');
      continue;
    }
    if (!style.font) {
      skip('missing-font');
      continue;
    }

    const sourceKey = makeFontKey(style.font);
    const target = targets.get(sourceKey);
    if (!target) {
      skip(ignored.has(sourceKey) ? 'ignored' : 'no-mapping');
      continue;
    }

    const targetKey = makeFontKey(target);
    if (targetKey === sourceKey) {
      skip('already-target');
      continue;
    }
    if (ignored.has(targetKey) || !available.has(targetKey)) {
      skip('missing-target-font');
      continue;
    }

    entries.push({
      styleId: style.id,
      styleName: style.name,
      from: style.font,
      to: target,
    });
  }

  return {
    entries,
    skipped,
    totals: { total: entries.length + skipped.length, update: entries.length, skip: skipped.length },
  };
}
