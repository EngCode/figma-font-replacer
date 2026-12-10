import type { PluginResponse, UiRequest } from '../../shared/messages';
import type { FontRef, PluginSettings, TextStyleInfo } from '../../shared/contracts';
import { DEFAULT_SETTINGS } from '../../shared/contracts';
import {
  FakeGateway,
  type FakeNodeSpec,
  type FakeVariableCollectionSpec,
} from '../../plugin/gateway/fakeGateway';
import { PluginRouter } from '../../plugin/router';
import type { UiTransport } from '../transport';

export const FIXTURE_FONTS = [
  { family: 'Inter', style: 'Regular' },
  { family: 'Inter', style: 'Medium' },
  { family: 'Inter', style: 'Semi Bold' },
  { family: 'Roboto Mono', style: 'Regular' },
  { family: 'Source Serif Pro', style: 'Regular' },
  { family: 'Source Serif Pro', style: 'Italic' },
  { family: 'Poppins', style: 'Regular' },
  { family: 'Poppins', style: 'Semi Bold' },
  { family: 'Poppins', style: 'Bold' },
];

export type FixtureId = 'default' | 'empty' | 'long-names' | 'many' | 'mixed';

export interface FixtureSummary {
  id: FixtureId;
  label: string;
  description: string;
}

interface Fixture extends FixtureSummary {
  tree: FakeNodeSpec;
  availableFonts: FontRef[];
  selectionIds?: string[];
  documentName: string;
  pageName: string;
  textStyles?: TextStyleInfo[];
  variableCollections?: FakeVariableCollectionSpec[];
  settings?: Partial<PluginSettings>;
}

export const FIXTURES: FixtureSummary[] = [
  {
    id: 'default',
    label: 'Default document',
    description: 'Mixed fonts, a missing font, styles, variables and instance overrides.',
  },
  {
    id: 'empty',
    label: 'Empty file',
    description: 'No text nodes, styles or variables: empty inventory, styles and variables states.',
  },
  {
    id: 'long-names',
    label: 'Long names',
    description: 'Long font, node and style names to check wrapping and table density.',
  },
  {
    id: 'many',
    label: 'Many fonts',
    description: 'Twenty-four distinct fonts to check long inventory and mapping lists.',
  },
  {
    id: 'mixed',
    label: 'Mixed segments',
    description: 'Multi-font runs to exercise segment review and per-range replacement.',
  },
];

const TREE: FakeNodeSpec = {
  id: 'page:1',
  name: 'Marketing site',
  type: 'PAGE',
  children: [
    {
      id: 'frame:hero',
      name: 'Hero',
      type: 'FRAME',
      children: [
        {
          id: 'text:hero-title',
          name: 'Hero title',
          type: 'TEXT',
          text: {
            characters: 'Design faster, together',
            fonts: [{ family: 'Inter', style: 'Medium' }],
            boundVariables: {
              fontFamily: ['V:family'],
              fontStyle: ['V:style'],
              fontWeight: ['V:weight'],
            },
          },
        },
        {
          id: 'text:hero-body',
          name: 'Hero body',
          type: 'TEXT',
          text: {
            characters: 'A mixed node with two fonts',
            fonts: [
              { family: 'Inter', style: 'Regular' },
              { family: 'Source Serif Pro', style: 'Italic' },
            ],
          },
        },
        {
          id: 'text:hero-cta',
          name: 'CTA label',
          type: 'TEXT',
          text: { characters: 'Get started', fonts: [{ family: 'Poppins', style: 'Bold' }], locked: true },
        },
      ],
    },
    {
      id: 'component:card',
      name: 'Card',
      type: 'COMPONENT',
      children: [
        {
          id: 'text:card-master',
          name: 'Card title master',
          type: 'TEXT',
          text: { characters: 'Master card title', fonts: [{ family: 'Inter', style: 'Semi Bold' }] },
        },
      ],
    },
    {
      id: 'instance:card',
      name: 'Card / default',
      type: 'INSTANCE',
      mainComponentId: 'component:card',
      mainComponentName: 'Card',
      children: [
        {
          id: 'text:card-title',
          name: 'Card title',
          type: 'TEXT',
          text: { characters: 'Instance override text', fonts: [{ family: 'Inter', style: 'Semi Bold' }] },
        },
      ],
    },
    {
      id: 'frame:footer',
      name: 'Footer',
      type: 'GROUP',
      children: [
        {
          id: 'text:footer-legal',
          name: 'Legal copy',
          type: 'TEXT',
          text: {
            characters: 'Terms and privacy',
            fonts: [{ family: 'Missing Sans', style: 'Regular' }],
            textStyleId: 'S:legal',
          },
        },
        {
          id: 'text:footer-code',
          name: 'Build id',
          type: 'TEXT',
          text: { characters: 'v1.4.2', fonts: [{ family: 'Roboto Mono', style: 'Regular' }] },
        },
        {
          id: 'text:footer-hidden',
          name: 'Hidden note',
          type: 'TEXT',
          text: { characters: 'hidden', fonts: [{ family: 'Inter', style: 'Regular' }], visible: false },
        },
      ],
    },
  ],
};

const STYLES: TextStyleInfo[] = [
  {
    id: 'S:legal',
    name: 'Legal/Caption',
    font: { family: 'Missing Sans', style: 'Regular' },
    remote: false,
    isLibrary: false,
  },
  {
    id: 'S:body',
    name: 'Body/Default',
    font: { family: 'Inter', style: 'Regular' },
    remote: false,
    isLibrary: false,
  },
];

const VARIABLE_COLLECTIONS: FakeVariableCollectionSpec[] = [
  {
    id: 'C:type',
    name: 'Typography',
    modes: [
      { modeId: 'M:light', name: 'Light' },
      { modeId: 'M:dark', name: 'Dark' },
    ],
    variables: [
      {
        id: 'V:family',
        name: 'font/family',
        collectionId: 'C:type',
        resolvedType: 'STRING',
        valuesByMode: { 'M:light': 'Inter', 'M:dark': 'Inter' },
      },
      {
        id: 'V:style',
        name: 'font/style',
        collectionId: 'C:type',
        resolvedType: 'STRING',
        valuesByMode: { 'M:light': 'Medium', 'M:dark': 'Medium' },
      },
      {
        id: 'V:weight',
        name: 'font/weight',
        collectionId: 'C:type',
        resolvedType: 'FLOAT',
        valuesByMode: { 'M:light': 500, 'M:dark': 500 },
      },
      {
        id: 'V:brandFamily',
        name: 'brand/family',
        collectionId: 'C:type',
        resolvedType: 'STRING',
        valuesByMode: { 'M:light': 'Poppins', 'M:dark': 'Poppins' },
      },
      {
        id: 'V:surface',
        name: 'surface',
        collectionId: 'C:type',
        resolvedType: 'COLOR',
        valuesByMode: { 'M:light': '#ffffff', 'M:dark': '#111111' },
      },
    ],
  },
];

const LONG_FAMILIES = {
  display: 'Supercalifragilistic Extra Condensed Display',
  interface: 'Inter Variable Optimized For Interfaces',
  hieroglyphs: 'Noto Sans Egyptian Hieroglyphs Extended',
  serif: 'Source Serif Pro Display Caption',
} as const;

function longNameFonts(): FontRef[] {
  return [
    { family: LONG_FAMILIES.display, style: 'Black Italic' },
    { family: LONG_FAMILIES.display, style: 'Extra Condensed Light' },
    { family: LONG_FAMILIES.interface, style: 'Regular' },
    { family: LONG_FAMILIES.hieroglyphs, style: 'Regular' },
    { family: LONG_FAMILIES.serif, style: 'Semi Bold Italic' },
    { family: 'Poppins', style: 'Bold' },
    { family: 'Inter', style: 'Regular' },
  ];
}

const LONG_NAMES_TREE: FakeNodeSpec = {
  id: 'page:long',
  name: 'International launch campaign',
  type: 'PAGE',
  children: [
    {
      id: 'frame:campaign',
      name: 'Campaign landing page — English (United Kingdom)',
      type: 'FRAME',
      children: [
        {
          id: 'text:campaign-headline',
          name: 'Campaign hero headline with a deliberately long layer name',
          type: 'TEXT',
          text: {
            characters: 'A very long headline used to check that table cells wrap instead of clipping',
            fonts: [{ family: LONG_FAMILIES.display, style: 'Black Italic' }],
          },
        },
        {
          id: 'text:campaign-subhead',
          name: 'Subheadline supporting copy',
          type: 'TEXT',
          text: {
            characters: 'Supporting copy in a variable-optimised family',
            fonts: [{ family: LONG_FAMILIES.interface, style: 'Regular' }],
          },
        },
        {
          id: 'text:campaign-cta',
          name: 'Primary call to action',
          type: 'TEXT',
          text: { characters: 'Start the trial', fonts: [{ family: 'Poppins', style: 'Bold' }] },
        },
      ],
    },
    {
      id: 'frame:legal',
      name: 'Legal and accessibility notes',
      type: 'GROUP',
      children: [
        {
          id: 'text:legal-copy',
          name: 'Regulatory footnote',
          type: 'TEXT',
          text: {
            characters: 'Terms and conditions apply',
            fonts: [{ family: LONG_FAMILIES.hieroglyphs, style: 'Regular' }],
            textStyleId: 'S:legal-long',
          },
        },
        {
          id: 'text:legal-hidden',
          name: 'Hidden localisation note',
          type: 'TEXT',
          text: { characters: 'hidden', fonts: [{ family: 'Inter', style: 'Regular' }], visible: false },
        },
      ],
    },
  ],
};

const LONG_NAMES_STYLES: TextStyleInfo[] = [
  {
    id: 'S:legal-long',
    name: 'Legal / Long-form regulatory caption for international markets',
    font: { family: LONG_FAMILIES.hieroglyphs, style: 'Regular' },
    remote: false,
    isLibrary: false,
  },
  {
    id: 'S:display-long',
    name: 'Display / Campaign headline and oversized editorial treatments',
    font: { family: LONG_FAMILIES.display, style: 'Black Italic' },
    remote: true,
    isLibrary: true,
  },
];

function manyFonts(): FontRef[] {
  return Array.from({ length: 24 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0');
    return { family: `Product Sans ${number}`, style: index % 3 === 0 ? 'Semi Bold' : 'Regular' };
  });
}

const MANY_FONTS_TREE: FakeNodeSpec = {
  id: 'page:many',
  name: 'Design system audit',
  type: 'PAGE',
  children: Array.from({ length: 6 }, (_, groupIndex) => {
    const fonts = manyFonts().slice(groupIndex * 4, groupIndex * 4 + 4);
    return {
      id: `frame:group-${groupIndex}`,
      name: `Section ${groupIndex + 1}`,
      type: 'FRAME' as const,
      children: fonts.map((font, index) => ({
        id: `text:many-${groupIndex}-${index}`,
        name: `${font.family} specimen`,
        type: 'TEXT' as const,
        text: {
          characters: `${font.family} ${font.style}`,
          fonts: [font],
        },
      })),
    };
  }),
};

const MIXED_TREE: FakeNodeSpec = {
  id: 'page:mixed',
  name: 'Mixed runs',
  type: 'PAGE',
  children: [
    {
      id: 'frame:editorial',
      name: 'Editorial block',
      type: 'FRAME',
      children: [
        {
          id: 'text:mixed-headline',
          name: 'Headline with inline emphasis',
          type: 'TEXT',
          text: {
            characters: 'Build once, publish everywhere',
            fonts: [
              { family: 'Inter', style: 'Regular' },
              { family: 'Source Serif Pro', style: 'Italic' },
              { family: 'Poppins', style: 'Bold' },
            ],
            runs: [
              { start: 0, end: 5, font: { family: 'Inter', style: 'Regular' } },
              { start: 5, end: 12, font: { family: 'Source Serif Pro', style: 'Italic' } },
              { start: 12, end: 29, font: { family: 'Poppins', style: 'Bold' } },
            ],
          },
        },
        {
          id: 'text:mixed-body',
          name: 'Body with a code span',
          type: 'TEXT',
          text: {
            characters: 'Use the token table to update styles',
            fonts: [
              { family: 'Inter', style: 'Regular' },
              { family: 'Roboto Mono', style: 'Regular' },
            ],
            runs: [
              { start: 0, end: 25, font: { family: 'Inter', style: 'Regular' } },
              { start: 25, end: 37, font: { family: 'Roboto Mono', style: 'Regular' } },
            ],
          },
        },
        {
          id: 'text:mixed-missing',
          name: 'Legacy caption',
          type: 'TEXT',
          text: { characters: 'Legacy caption', fonts: [{ family: 'Missing Sans', style: 'Regular' }] },
        },
      ],
    },
  ],
};

const FIXTURE_DATA: Record<FixtureId, Fixture> = {
  default: {
    id: 'default',
    label: 'Default document',
    description: 'Mixed fonts, a missing font, styles, variables and instance overrides.',
    tree: TREE,
    availableFonts: [...FIXTURE_FONTS],
    selectionIds: ['frame:hero'],
    documentName: 'Font Swap — demo file',
    pageName: 'Marketing site',
    textStyles: STYLES,
    variableCollections: VARIABLE_COLLECTIONS,
  },
  empty: {
    id: 'empty',
    label: 'Empty file',
    description: 'No text nodes, styles or variables: empty inventory, styles and variables states.',
    tree: { id: 'page:empty', name: 'Empty page', type: 'PAGE', children: [] },
    availableFonts: [
      { family: 'Inter', style: 'Regular' },
      { family: 'Poppins', style: 'Bold' },
    ],
    selectionIds: [],
    documentName: 'Font Swap — empty file',
    pageName: 'Empty page',
    textStyles: [],
    variableCollections: [],
  },
  'long-names': {
    id: 'long-names',
    label: 'Long names',
    description: 'Long font, node and style names to check wrapping and table density.',
    tree: LONG_NAMES_TREE,
    availableFonts: longNameFonts(),
    selectionIds: ['frame:campaign'],
    documentName: 'Font Swap — international launch campaign with a long file name',
    pageName: 'Campaign — English (United Kingdom)',
    textStyles: LONG_NAMES_STYLES,
    variableCollections: VARIABLE_COLLECTIONS,
  },
  many: {
    id: 'many',
    label: 'Many fonts',
    description: 'Twenty-four distinct fonts to check long inventory and mapping lists.',
    tree: MANY_FONTS_TREE,
    availableFonts: manyFonts(),
    selectionIds: [],
    documentName: 'Font Swap — design system audit',
    pageName: 'Design system audit',
    textStyles: [],
    variableCollections: [],
  },
  mixed: {
    id: 'mixed',
    label: 'Mixed segments',
    description: 'Multi-font runs to exercise segment review and per-range replacement.',
    tree: MIXED_TREE,
    availableFonts: [...FIXTURE_FONTS],
    selectionIds: ['frame:editorial'],
    documentName: 'Font Swap — mixed runs',
    pageName: 'Mixed runs',
    textStyles: [],
    variableCollections: [],
  },
};

const FIXTURE_IDS = new Set<string>(FIXTURES.map((fixture) => fixture.id));

/** Reads ``?fixture=long-names``; unknown or missing values fall back to the default. */
export function fixtureFromSearch(search: string): FixtureId {
  const requested = new URLSearchParams(search).get('fixture');
  return requested && FIXTURE_IDS.has(requested) ? (requested as FixtureId) : 'default';
}

/**
 * Browser harness: same router, same contracts, in-memory gateway.
 * Keeps the UI honest without a Figma runtime.
 */
export function createMockTransport(fixtureId: FixtureId = 'default'): UiTransport {
  const fixture = FIXTURE_DATA[fixtureId] ?? FIXTURE_DATA.default;
  const requestedTheme = new URLSearchParams(window.location.search).get('theme');
  const theme =
    requestedTheme === 'light' || requestedTheme === 'dark' ? requestedTheme : undefined;
  const gateway = new FakeGateway({
    tree: fixture.tree,
    availableFonts: fixture.availableFonts,
    selectionIds: fixture.selectionIds,
    documentName: fixture.documentName,
    pageName: fixture.pageName,
    textStyles: fixture.textStyles,
    settings: {
      ...DEFAULT_SETTINGS,
      scope: 'page',
      ...fixture.settings,
      ...(theme ? { theme } : {}),
    },
    variableCollections: fixture.variableCollections,
  });
  const router = new PluginRouter(gateway, () => undefined);
  const listeners = new Set<(response: PluginResponse) => void>();

  return {
    send(request: UiRequest) {
      void router.handle(request).then((response: PluginResponse) => {
        queueMicrotask(() => {
          for (const listener of listeners) listener(response);
        });
      });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
