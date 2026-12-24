import Ajv2020 from 'ajv/dist/2020';
import type { SpecIssue } from '../../lib/api';

export type Draft = Record<string, unknown>;
export interface SchemaNode {
  $ref?: string;
  title?: string;
  description?: string;
  type?: string;
  enum?: (string | number)[];
  anyOf?: SchemaNode[];
  properties?: Record<string, SchemaNode>;
  required?: string[];
  items?: SchemaNode;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  default?: unknown;
  $defs?: Record<string, SchemaNode>;
}

export function resolveNode(node: SchemaNode, root: SchemaNode): SchemaNode {
  if (node.$ref) return resolveNode(root.$defs?.[node.$ref.split('/').pop()!] ?? {}, root);
  if (node.anyOf) return resolveNode(node.anyOf.find((n) => n.type !== 'null') ?? {}, root);
  return node;
}

export function changeAt(draft: Draft, path: string[], value: unknown): Draft {
  const next = structuredClone(draft);
  let cursor = next;
  for (const part of path.slice(0, -1)) {
    if (!cursor[part] || typeof cursor[part] !== 'object') cursor[part] = {};
    cursor = cursor[part] as Draft;
  }
  cursor[path[path.length - 1]] = value;
  return next;
}

const TYPES: Record<string, string> = { integer: 'a whole number', number: 'a number', string: 'text', array: 'a list', object: 'a group of settings', boolean: 'yes or no' };
/** The validator's message as a person would say it. */
function plainMessage(keyword: string, params: Record<string, unknown>, fallback = 'This value doesn’t fit.'): string {
  if (keyword === 'required' || keyword === 'minLength' || keyword === 'minItems') return NEEDED;
  if (keyword === 'minimum') return `This has to be ${Number(params.limit).toLocaleString()} or more`;
  if (keyword === 'maximum') return `This has to be ${Number(params.limit).toLocaleString()} or less`;
  if (keyword === 'type' && TYPES[String(params.type)]) return `This has to be ${TYPES[String(params.type)]}`;
  if (keyword === 'enum' && Array.isArray(params.allowedValues)) return `Pick one of ${params.allowedValues.join(', ')}`;
  if (keyword === 'additionalProperties') return `“${String(params.additionalProperty)}” isn’t a setting here`;
  return fallback.charAt(0).toUpperCase() + fallback.slice(1);
}

export const NEEDED = 'This one is needed';
export const isBlank = (v: unknown) => v == null || v === '' || (Array.isArray(v) && !v.length);
export const valueAt = (draft: Draft, path: (string | number)[]) => path.reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined), draft);

export function schemaValidator(schema: object) {
  const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
  return (draft: Draft): SpecIssue[] => {
    if (validate(draft)) return [];
    return (validate.errors ?? []).filter((e) => e.keyword !== 'anyOf' && !(e.keyword === 'type' && e.params.type === 'null')).map((e) => ({
      path: [
        ...e.instancePath.split('/').filter(Boolean).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~')),
        ...(e.keyword === 'required' ? [e.params.missingProperty] : []),
      ],
      message: plainMessage(e.keyword, e.params, e.message),
    }));
  };
}

export const fieldId = (path: (string | number)[]) => `spec-${path.join('-')}`;
