/*
 * Humidifier Card - a Lovelace card for Home Assistant
 * Copyright (C) 2026 Humidifier Card contributors
 *
 * This program is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 3 as published by
 * the Free Software Foundation. It is distributed WITHOUT ANY WARRANTY; see
 * the GNU General Public License in LICENSE for details.
 *
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { ENTITY_SUFFIXES, ORIENTATIONS, SLOTS, type Slot } from './const';
import type { HomeAssistant, HumidifierCardConfig } from './types';

export type ResolvedEntities = Partial<Record<Slot, string>>;

type Registry = HomeAssistant['entities'];

/** Endings a power switch is known to use, for preselecting one on a new card. */
const POWER_SUFFIXES = ['_humidifier', '_humidifying', '_power'];

const objectId = (entityId: string): string => entityId.slice(entityId.indexOf('.') + 1);

function matchesSlot(entityId: string, slot: Slot): boolean {
  const { domain, suffix } = ENTITY_SUFFIXES[slot];
  return entityId.startsWith(`${domain}.`) && entityId.endsWith(suffix);
}

function sharedStart(a: string, b: string): number {
  let length = 0;
  while (length < a.length && a[length] === b[length]) length++;
  return length;
}

/** Ids of the other entities on the same device as `entityId`. */
function deviceSiblings(entityId: string, registry: Registry): string[] {
  const deviceId = registry?.[entityId]?.device_id;
  if (!registry || !deviceId) return [];
  return Object.keys(registry).filter(
    (id) => id !== entityId && registry[id].device_id === deviceId,
  );
}

/** The sibling that fits `slot`; on a tie, the id closest to the power switch's. */
function findSibling(slot: Slot, entityId: string, siblings: string[]): string | undefined {
  const own = objectId(entityId);
  return siblings
    .filter((id) => matchesSlot(id, slot))
    .sort(
      (a, b) =>
        sharedStart(objectId(b), own) - sharedStart(objectId(a), own) ||
        a.length - b.length ||
        a.localeCompare(b),
    )[0];
}

/** The power switch of the first humidifier-like device, to preselect on a new card. */
export function findPowerSwitch(registry: Registry): string | undefined {
  for (const id of Object.keys(registry ?? {})) {
    if (!matchesSlot(id, 'target_humidity')) continue;

    const switches = deviceSiblings(id, registry).filter(
      (other) =>
        other.startsWith('switch.') && !matchesSlot(other, 'light') && !matchesSlot(other, 'sound'),
    );
    const known = switches.find((other) => POWER_SUFFIXES.some((end) => other.endsWith(end)));
    if (known) return known;
    if (switches.length === 1) return switches[0];
  }
  return undefined;
}

/**
 * Resolve every slot to an entity id.
 * Order per slot: explicit `entities.<slot>` override, then `entity` and its device's other
 * entities, then `<domain>.<prefix><suffix>`. Slots listed in `hide` are dropped entirely.
 */
export function resolveEntities(
  config: HumidifierCardConfig,
  registry?: Registry,
): ResolvedEntities {
  const hidden = new Set(config.hide ?? []);
  const siblings = config.entity ? deviceSiblings(config.entity, registry) : [];
  const resolved: ResolvedEntities = {};

  for (const slot of SLOTS) {
    if (hidden.has(slot)) continue;

    const override = config.entities?.[slot];
    if (override) {
      resolved[slot] = override;
      continue;
    }

    if (config.entity) {
      const found = slot === 'power' ? config.entity : findSibling(slot, config.entity, siblings);
      if (found) {
        resolved[slot] = found;
        continue;
      }
    }

    if (config.prefix) {
      const { domain, suffix } = ENTITY_SUFFIXES[slot];
      resolved[slot] = `${domain}.${config.prefix}${suffix}`;
    }
  }

  return resolved;
}

/** Throws a user-facing error when the config cannot produce a usable card. */
export function validateConfig(config: HumidifierCardConfig): void {
  if (!config || typeof config !== 'object') {
    throw new Error('humidifier-card: no configuration provided');
  }

  if (config.hide && !Array.isArray(config.hide)) {
    throw new Error('humidifier-card: `hide` must be a list of slot names');
  }

  const unknownHidden = (config.hide ?? []).filter((slot) => !SLOTS.includes(slot));
  if (unknownHidden.length) {
    throw new Error(
      `humidifier-card: unknown slot(s) in \`hide\`: ${unknownHidden.join(', ')}. ` +
        `Valid slots: ${SLOTS.join(', ')}`,
    );
  }

  const unknownEntities = Object.keys(config.entities ?? {}).filter(
    (slot) => !SLOTS.includes(slot as Slot),
  );
  if (unknownEntities.length) {
    throw new Error(
      `humidifier-card: unknown slot(s) in \`entities\`: ${unknownEntities.join(', ')}. ` +
        `Valid slots: ${SLOTS.join(', ')}`,
    );
  }

  if (config.orientation && !ORIENTATIONS.includes(config.orientation)) {
    throw new Error(`humidifier-card: \`orientation\` must be one of: ${ORIENTATIONS.join(', ')}`);
  }

  if (config.entity && !String(config.entity).startsWith('switch.')) {
    throw new Error("humidifier-card: `entity` must be the humidifier's power `switch.*` entity");
  }

  if (!config.entity && !config.prefix && !config.entities?.power) {
    throw new Error(
      "humidifier-card: set `entity` to the humidifier's power switch, " +
        'or use `prefix` or `entities.power`',
    );
  }
}
