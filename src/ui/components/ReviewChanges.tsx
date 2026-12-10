import type {
  FontRef,
  FontVariablesSnapshot,
  ReplacementPlan,
  ScanScope,
  ScanSummary,
  SegmentOverride,
} from '../../shared/contracts';
import {
  familyKey,
  styleEquivalences,
  type FamilyGroup,
  type FamilyTarget,
} from '../../shared/family';
import { SegmentReview } from './SegmentReview';

export interface ReviewChangesProps {
  families: FamilyGroup[];
  targets: Readonly<Record<string, FamilyTarget>>;
  fonts: FontRef[];
  variables: FontVariablesSnapshot | null;
  scan: ScanSummary | null;
  plan: ReplacementPlan;
  scope: ScanScope;
  ignoredFontKeys: string[];
  busy: boolean;
  segmentOverrides: Record<string, SegmentOverride[]>;
  onSegmentChange: (nodeId: string, overrides: SegmentOverride[]) => void;
  onRescan: () => void;
}

const SCOPE_LABEL: Record<ScanScope, string> = {
  selection: 'Selection',
  page: 'Page',
  file: 'File',
};

function variableValue(
  variables: FontVariablesSnapshot | null,
  binding: { id: string } | undefined,
): string | null {
  if (!binding) return null;
  for (const collection of variables?.collections ?? []) {
    const variable = collection.variables.find((entry) => entry.id === binding.id);
    if (!variable) continue;
    const value = variable.valuesByMode[0]?.value;
    if (value !== null && value !== undefined) return String(value);
  }
  return null;
}

export function ReviewChanges({
  families,
  targets,
  fonts,
  variables,
  scan,
  plan,
  scope,
  ignoredFontKeys,
  busy,
  segmentOverrides,
  onSegmentChange,
  onRescan,
}: ReviewChangesProps): JSX.Element {
  const nodeById = new Map((scan?.nodes ?? []).map((node) => [node.nodeId, node]));
  const replaceEntries = plan.entries.filter((entry) => entry.action === 'replace');
  const textLayers = replaceEntries.length;
  const familyKeys = new Set(
    replaceEntries.flatMap((entry) => entry.from.map((font) => familyKey(font.family))),
  );
  const instanceLayers = replaceEntries.filter(
    (entry) => nodeById.get(entry.nodeId)?.isInstanceText,
  ).length;
  const mappedFamilies = families.filter((family) => targets[family.key]);
  const keptFamilies = families.filter((family) => !targets[family.key]);
  const hasSegments = plan.entries.some(
    (entry) => (entry.segments?.length ?? 0) > 0 || (entry.rangeTargets?.length ?? 0) > 0,
  );

  return (
    <div className="review">
      <div className="reviewHead">
        <div>
          <h2 className="fontsTitle">Review changes</h2>
          <p className="fontsSubtitle">Check the mapping before updating your selection.</p>
        </div>
        <span className="chip reviewScope">{SCOPE_LABEL[scope]}</span>
      </div>

      <div className="reviewStats">
        <div className="reviewStat">
          <span className="reviewStat__value">{textLayers}</span>
          <span className="reviewStat__label">Text layers</span>
        </div>
        <div className="reviewStat">
          <span className="reviewStat__value">{familyKeys.size}</span>
          <span className="reviewStat__label">Font families</span>
        </div>
        <div className="reviewStat">
          <span className="reviewStat__value">{instanceLayers}</span>
          <span className="reviewStat__label">Instance layers</span>
        </div>
      </div>

      {mappedFamilies.length > 0 ? (
        <section className="reviewMapping" aria-label="Replacement mapping">
          <div className="reviewMapping__head">
            <span className="reviewMapping__title">Replacement mapping</span>
            <span className="reviewMapping__count">{textLayers} layers</span>
          </div>
          <div className="reviewMapping__body">
            {mappedFamilies.map((family) => {
              const target = targets[family.key]!;
              const literal = target.kind === 'family' ? target : null;
              const familyBinding = target.kind === 'variables' ? target.family : undefined;
              const styleBinding = target.kind === 'variables' ? target.style : undefined;
              const weightBinding = target.kind === 'variables' ? target.weight : undefined;
              const resolved = variableValue(variables, familyBinding);
              const fallback =
                literal &&
                styleEquivalences(family, literal.family, fonts, ignoredFontKeys).some(
                  (pair) =>
                    pair.to &&
                    pair.from.style.toLowerCase().replace(/\s+/g, '') !==
                      pair.to.style.toLowerCase().replace(/\s+/g, ''),
                );
              return (
                <div className="mappingCard" key={family.key}>
                  <div className="mappingCard__side">
                    <span className="mappingCard__label">Current font</span>
                    <span className="mappingCard__value">{family.family}</span>
                    <span className="mappingCard__sub">
                      {family.styles.map((style) => style.font.style).join(' · ')}
                    </span>
                  </div>
                  <span className="mappingCard__arrow" aria-hidden="true">
                    →
                  </span>
                  <div className="mappingCard__side">
                    <span className="mappingCard__label">
                      {literal ? 'Replacement family' : 'Family variable'}
                    </span>
                    <span className="mappingCard__value">
                      {literal
                        ? literal.family
                        : familyBinding
                          ? `${familyBinding.collectionName} / ${familyBinding.name}`
                          : 'Variables'}
                    </span>
                    <span className="mappingCard__sub">
                      {literal
                        ? fallback
                          ? 'Closest available weight'
                          : 'Weights match'
                        : resolved
                          ? `Resolves to ${resolved}`
                          : 'Variable binding'}
                      {styleBinding ? ` · style ${styleBinding.name}` : ''}
                      {weightBinding ? ` · weight ${weightBinding.name}` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <p className="reviewEmpty">No family has a target yet. Go back and pick a replacement.</p>
      )}

      <div className="reviewCallout">
        <span className="reviewCallout__icon" aria-hidden="true">
          Aa
        </span>
        <div>
          <strong>Automatic weight matching</strong>
          <span>Font Swap uses the closest available weight for each layer.</span>
        </div>
      </div>

      {keptFamilies.length > 0 ? (
        <div className="reviewKept">
          <span>
            {keptFamilies.length} famil{keptFamilies.length === 1 ? 'y' : 'ies'} kept as is
          </span>
          <span className="reviewKept__names">
            {keptFamilies.map((family) => family.family).join(', ')}
          </span>
        </div>
      ) : null}

      {plan.totals.skip > 0 ? (
        <p className="reviewSkip">
          {plan.totals.skip} layer{plan.totals.skip === 1 ? '' : 's'} will be skipped. Apply reports
          every reason.
        </p>
      ) : null}

      {hasSegments ? (
        <SegmentReview
          entries={plan.entries}
          fonts={fonts}
          mappings={plan.mappings}
          overrides={segmentOverrides}
          busy={busy}
          onChange={onSegmentChange}
        />
      ) : null}

      {scope === 'file' ? (
        <p className="reviewSkip">A whole-file run asks for confirmation before writing.</p>
      ) : null}

      <button type="button" className="linkButton reviewRescan" onClick={onRescan} disabled={busy}>
        Rescan the document
      </button>
    </div>
  );
}
