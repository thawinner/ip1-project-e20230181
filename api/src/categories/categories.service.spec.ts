import { ConflictException, NotFoundException } from '@nestjs/common';
import { CategoriesService } from './categories.service.js';

describe('CategoriesService', () => {
  let service: CategoriesService;

  beforeEach(() => {
    service = new CategoriesService();
  });

  it('creates a category with the next id, an empty description and both dates', () => {
    const drinks = service.create({ name: 'Drinks' });
    const snacks = service.create({
      name: 'Snacks',
      description: 'Chips and nuts',
    });
    expect(drinks).toMatchObject({ id: 1, name: 'Drinks', description: '' });
    expect(snacks).toMatchObject({ id: 2, description: 'Chips and nuts' });
    expect(drinks.createdAt).toBeInstanceOf(Date);
    expect(drinks.updatedAt).toEqual(drinks.createdAt);
  });

  it('lists categories sorted by name', () => {
    service.create({ name: 'Snacks' });
    service.create({ name: 'Drinks' });
    service.create({ name: 'Canned food' });
    expect(service.findAll().map((c) => c.name)).toEqual([
      'Canned food',
      'Drinks',
      'Snacks',
    ]);
  });

  it('finds one by id, or answers 404 "Not found"', () => {
    service.create({ name: 'Drinks' });
    expect(service.findOne(1).name).toBe('Drinks');
    expect(() => service.findOne(99)).toThrow(
      new NotFoundException('Not found'),
    );
  });

  it('refuses a name already used, ignoring case (409)', () => {
    service.create({ name: 'Drinks' });
    let error: unknown;
    try {
      service.create({ name: 'DRINKS' });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toEqual({
      message: 'This name is already used',
      fields: { name: 'This name is already used' },
    });
    expect(service.findAll()).toHaveLength(1);
  });

  it('updates only the fields sent and moves updatedAt', () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T01:00:00Z') });
    service.create({ name: 'Drinks', description: 'Cold' });
    vi.setSystemTime(new Date('2026-12-02T01:00:00Z'));
    const updated = service.update(1, { name: 'Cold drinks' });
    vi.useRealTimers();
    expect(updated).toMatchObject({ name: 'Cold drinks', description: 'Cold' });
    expect(updated.createdAt.toISOString()).toBe('2026-12-01T01:00:00.000Z');
    expect(updated.updatedAt.toISOString()).toBe('2026-12-02T01:00:00.000Z');
  });

  it('lets a category keep its own name, in another case too', () => {
    service.create({ name: 'Drinks' });
    expect(service.update(1, { name: 'DRINKS' }).name).toBe('DRINKS');
  });

  it('refuses to rename to another category name, or to update a missing one', () => {
    service.create({ name: 'Drinks' });
    service.create({ name: 'Snacks' });
    expect(() => service.update(2, { name: 'drinks' })).toThrow(
      ConflictException,
    );
    expect(() => service.update(99, { name: 'Rice' })).toThrow(
      NotFoundException,
    );
  });

  it('deletes a category, then it is gone (404 the second time)', () => {
    service.create({ name: 'Drinks' });
    service.remove(1);
    expect(service.findAll()).toEqual([]);
    expect(() => service.remove(1)).toThrow(NotFoundException);
  });

  it('does not reuse the id of a deleted category', () => {
    service.create({ name: 'Drinks' });
    service.remove(1);
    expect(service.create({ name: 'Snacks' }).id).toBe(2);
  });
});
