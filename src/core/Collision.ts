import Phaser from 'phaser';

export type MatterBody = NonNullable<Phaser.Physics.Matter.Image['body']>;
export type LabeledBody = MatterBody & { label: string };

export interface CollisionPair {
  bodyA: LabeledBody;
  bodyB: LabeledBody;
  collision: { normal: { x: number; y: number } };
}

export interface CollisionEvent {
  pairs: CollisionPair[];
}

export function pairHasLabel(pair: CollisionPair, label: string): boolean {
  return pair.bodyA.label === label || pair.bodyB.label === label;
}

export function otherLabel(pair: CollisionPair, known: string): string | undefined {
  if (pair.bodyA.label === known) return pair.bodyB.label;
  if (pair.bodyB.label === known) return pair.bodyA.label;
  return undefined;
}
