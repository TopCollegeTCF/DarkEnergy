import type { Contact, PhysicsCollider } from './physics/PhysicsWorld';

/** Группы столкновений: клоны сталкиваются с рельефом и сенсорами, но не друг с другом. */
export const CATEGORY_CLONE = 0x0002;
export const CATEGORY_TERRAIN = 0x0004;
export const CATEGORY_SENSOR = 0x0008;

export const CLONE_FILTER = CATEGORY_TERRAIN | CATEGORY_SENSOR;
export const TERRAIN_GROUPS = { membership: CATEGORY_TERRAIN, filter: CATEGORY_CLONE } as const;
export const SENSOR_GROUPS = { membership: CATEGORY_SENSOR, filter: CATEGORY_CLONE } as const;

export function contactHasLabel(contact: Contact, label: string): boolean {
  return contact.a.label === label || contact.b.label === label;
}

/** Второй участник контакта, если первый имеет метку `known`. */
export function otherCollider(contact: Contact, known: string): PhysicsCollider | undefined {
  if (contact.a.label === known) return contact.b;
  if (contact.b.label === known) return contact.a;
  return undefined;
}

export function colliderWithLabel(contact: Contact, label: string): PhysicsCollider | undefined {
  if (contact.a.label === label) return contact.a;
  if (contact.b.label === label) return contact.b;
  return undefined;
}
