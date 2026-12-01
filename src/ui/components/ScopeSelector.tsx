import type { ScanSummary } from '../../shared/contracts';

export interface ScopeSelectorProps {
  scan: ScanSummary | null;
  value: string;
  onChange: (value: string) => void;
}

interface ScopeOption {
  id: string;
  name: string;
  count: number;
}

function collect(scan: ScanSummary | null, kind: 'page' | 'component' | 'instance'): ScopeOption[] {
  if (!scan) return [];
  const options = new Map<string, ScopeOption>();
  for (const node of scan.nodes) {
    const id = kind === 'page' ? node.pageId : kind === 'component' ? node.componentId : node.instanceId;
    const name =
      kind === 'page' ? node.pageName : kind === 'component' ? node.componentName : node.instanceName;
    if (!id || !name) continue;
    const key = `${kind}:${id}`;
    const current = options.get(key);
    if (current) current.count += 1;
    else options.set(key, { id: key, name, count: 1 });
  }
  return [...options.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Returns the node IDs in a scope, or null when the selector should not filter. */
export function scopeNodeIds(scan: ScanSummary | null, value: string): Set<string> | null {
  if (!scan || value === 'all') return null;
  const separator = value.indexOf(':');
  if (separator < 0) return null;
  const kind = value.slice(0, separator);
  const id = value.slice(separator + 1);
  const nodes = scan.nodes.filter((node) =>
    kind === 'page'
      ? node.pageId === id
      : kind === 'component'
        ? node.componentId === id
        : kind === 'instance'
          ? node.instanceId === id
          : false,
  );
  return new Set(nodes.map((node) => node.nodeId));
}

export function ScopeSelector({ scan, value, onChange }: ScopeSelectorProps): JSX.Element | null {
  if (!scan) return null;
  const pages = collect(scan, 'page');
  const components = collect(scan, 'component');
  const instances = collect(scan, 'instance');
  if (pages.length === 0 && components.length === 0 && instances.length === 0) return null;

  return (
    <label className="field scopeSelector">
      <span className="field__label">Limit replacements to</span>
      <select
        className="field__input"
        aria-label="Limit replacements to"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="all">All scanned text</option>
        <optgroup label="Pages">
          {pages.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} ({option.count})
            </option>
          ))}
        </optgroup>
        {components.length > 0 ? (
          <optgroup label="Components">
            {components.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name} ({option.count})
              </option>
            ))}
          </optgroup>
        ) : null}
        {instances.length > 0 ? (
          <optgroup label="Instances">
            {instances.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name} ({option.count})
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
    </label>
  );
}
