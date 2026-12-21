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

import type { Orientation, Slot } from './const';

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown> & { friendly_name?: string; icon?: string };
  last_changed: string;
  last_updated: string;
}

/** The slice of the frontend's entity registry entry we use. Disabled entities are absent. */
export interface EntityRegistryEntry {
  entity_id: string;
  device_id?: string | null;
}

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  /** Entity registry keyed by entity id; replaced with a new object when it changes. */
  entities?: Record<string, EntityRegistryEntry>;
  themes: unknown;
  language: string;
  localize: (key: string, ...args: unknown[]) => string;
  /** Present on Home Assistant 2023.7+; used to honour entity/state translations. */
  formatEntityState?: (stateObj: HassEntity, state?: string) => string;
  callService: (
    domain: string,
    service: string,
    serviceData?: Record<string, unknown>,
  ) => Promise<unknown>;
}

export interface HumidifierCardConfig {
  type: string;
  /** The power switch; the other slots are found on its device. */
  entity?: string;
  prefix?: string;
  name?: string;
  orientation?: Orientation;
  show_status?: boolean;
  mode_on?: string;
  dim_when_off?: boolean;
  hide?: Slot[];
  entities?: Partial<Record<Slot, string>>;
}

export interface LovelaceCard extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(config: HumidifierCardConfig): void;
  getCardSize(): number;
  getGridOptions?(): { columns: number; rows: number | 'auto' };
}

declare global {
  interface Window {
    customCards?: Array<{
      type: string;
      name: string;
      description: string;
      preview?: boolean;
      documentationURL?: string;
    }>;
  }
}
