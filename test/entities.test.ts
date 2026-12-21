import { describe, expect, it } from 'vitest';

import { SLOTS } from '../src/const';
import { findPowerSwitch, resolveEntities, validateConfig } from '../src/entities';
import type { HumidifierCardConfig } from '../src/types';

const base: HumidifierCardConfig = {
  type: 'custom:humidifier-card',
  prefix: 'smart_humidifier',
};

describe('resolveEntities', () => {
  it('derives every entity id from the prefix', () => {
    expect(resolveEntities(base)).toEqual({
      power: 'switch.smart_humidifier_humidifier',
      mode: 'select.smart_humidifier_mode',
      fan_level: 'number.smart_humidifier_fan_level',
      target_humidity: 'number.smart_humidifier_target_humidity',
      humidity: 'sensor.smart_humidifier_humidity',
      light: 'switch.smart_humidifier_indicator_light',
      sound: 'switch.smart_humidifier_sound_buzzer',
      connection: 'binary_sensor.smart_humidifier_connection_status',
      fault: 'sensor.smart_humidifier_device_fault',
    });
  });

  it('covers every declared slot', () => {
    expect(Object.keys(resolveEntities(base)).sort()).toEqual([...SLOTS].sort());
  });

  it('lets an explicit entity override the derived id', () => {
    const resolved = resolveEntities({ ...base, entities: { fan_level: 'number.other' } });
    expect(resolved.fan_level).toBe('number.other');
    expect(resolved.mode).toBe('select.smart_humidifier_mode');
  });

  it('omits hidden slots', () => {
    const resolved = resolveEntities({ ...base, hide: ['sound', 'fault'] });
    expect(resolved.sound).toBeUndefined();
    expect(resolved.fault).toBeUndefined();
    expect(resolved.power).toBeDefined();
  });

  it('works with no prefix when entities are given explicitly', () => {
    const resolved = resolveEntities({
      type: 'custom:humidifier-card',
      entities: { power: 'switch.a', mode: 'select.b' },
    });
    expect(resolved).toEqual({ power: 'switch.a', mode: 'select.b' });
  });
});

describe('resolveEntities from a picked power switch', () => {
  const ID = 'office_office_smart_humidifier_office_smart_humidifier';
  const POWER = `switch.${ID}_humidifying`;
  const type = 'custom:humidifier-card';

  const registry = (ids: string[], device_id: string | null = 'dev1') =>
    Object.fromEntries(ids.map((entity_id) => [entity_id, { entity_id, device_id }]));

  const others = {
    mode: `select.${ID}_mode`,
    fan_level: `number.${ID}_fan_level`,
    target_humidity: `number.${ID}_target_humidity`,
    humidity: `sensor.${ID}_humidity`,
    light: `switch.${ID}_indicator_light`,
    sound: `switch.${ID}_sound_buzzer`,
    connection: `binary_sensor.${ID}_connection_status`,
    fault: `sensor.${ID}_device_fault`,
  };
  const device = registry([POWER, `sensor.${ID}_temperature`, ...Object.values(others)]);

  it('finds every other slot on the device, whatever the switch is called', () => {
    expect(resolveEntities({ type, entity: POWER }, device)).toEqual({ power: POWER, ...others });
  });

  it('ignores entities of other devices', () => {
    const two = {
      ...registry([POWER]),
      ...registry([`number.${ID}_fan_level`], 'dev2'),
      ...registry([`select.${ID}_mode`], null),
    };
    expect(resolveEntities({ type, entity: POWER }, two)).toEqual({ power: POWER });
  });

  it('breaks ties by the id closest to the power switch', () => {
    const tied = { ...registry(['sensor.a_humidity', `sensor.${ID}_room_humidity`]), ...device };
    expect(resolveEntities({ type, entity: POWER }, tied).humidity).toBe(others.humidity);
  });

  it('honours overrides and hide', () => {
    const resolved = resolveEntities(
      { type, entity: POWER, entities: { mode: 'select.other' }, hide: ['sound'] },
      device,
    );
    expect(resolved.mode).toBe('select.other');
    expect(resolved.sound).toBeUndefined();
    expect(resolved.light).toBe(others.light);
  });

  it('resolves only the power without registry data or a device', () => {
    expect(resolveEntities({ type, entity: POWER })).toEqual({ power: POWER });
    expect(resolveEntities({ type, entity: POWER }, registry([POWER], null))).toEqual({
      power: POWER,
    });
  });

  it('falls back to the prefix for slots the device lacks', () => {
    const resolved = resolveEntities({ type, entity: POWER, prefix: 'old' }, registry([POWER]));
    expect(resolved.power).toBe(POWER);
    expect(resolved.mode).toBe('select.old_mode');
  });

  it('suggests the power switch of a device with a target humidity', () => {
    expect(findPowerSwitch({ ...registry(['switch.lamp'], 'dev0'), ...device })).toBe(POWER);
    expect(findPowerSwitch(registry(['switch.lamp']))).toBeUndefined();
    expect(findPowerSwitch(undefined)).toBeUndefined();
  });

  it('suggests nothing when the power switch is ambiguous', () => {
    const ids = ['number.x_target_humidity', 'switch.x_child_lock', 'switch.x_main'];
    expect(findPowerSwitch(registry(ids))).toBeUndefined();
  });
});

describe('validateConfig', () => {
  it('accepts a prefix-only config', () => {
    expect(() => validateConfig(base)).not.toThrow();
  });

  it('accepts an explicit power entity without a prefix', () => {
    expect(() =>
      validateConfig({ type: 'custom:humidifier-card', entities: { power: 'switch.a' } }),
    ).not.toThrow();
  });

  it('accepts a switch as entity and rejects other domains', () => {
    const type = 'custom:humidifier-card';
    expect(() => validateConfig({ type, entity: 'switch.a' })).not.toThrow();
    expect(() => validateConfig({ type, entity: 'number.a' })).toThrow(/switch/);
  });

  it('accepts known orientations only', () => {
    expect(() => validateConfig({ ...base, orientation: 'vertical' })).not.toThrow();
    expect(() => validateConfig({ ...base, orientation: 'horizontal' })).not.toThrow();
    expect(() => validateConfig({ ...base, orientation: 'diagonal' as never })).toThrow(
      /horizontal, vertical/,
    );
  });

  it('rejects a config with neither prefix nor power entity', () => {
    expect(() =>
      validateConfig({ type: 'custom:humidifier-card', entities: { mode: 'select.b' } }),
    ).toThrow(/prefix/);
  });

  it('rejects unknown slot names', () => {
    expect(() => validateConfig({ ...base, hide: ['pressure' as never] })).toThrow(/unknown slot/);
    expect(() => validateConfig({ ...base, entities: { pressure: 'sensor.x' } as never })).toThrow(
      /unknown slot/,
    );
  });

  it('rejects a non-list hide value', () => {
    expect(() => validateConfig({ ...base, hide: 'sound' as never })).toThrow(/must be a list/);
  });
});
