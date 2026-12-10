import { describe, expect, it } from 'vitest';
import { RebuildDatabase, ensureInitialized } from '../db/database';
import { applyBackupImport, exportDatabaseToJson, previewBackupImport } from '../db/backup';
import { uuid } from '../domain/seed';

describe('IndexedDB Backup Export -> Wipe -> Import Round-Trip', () => {
  it('restores identical data without loss and isolates catalog edits from meal history', async () => {
    const testDb = new RebuildDatabase(`rebuild_test_${Date.now()}`);
    await ensureInitialized(testDb);

    // Add real user data (weight + meal + multi-sport activity)
    await testDb.weights.put({
      id: uuid(),
      date: '2026-12-08',
      kg: 68.7,
      loggedAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    });

    await testDb.activities.put({
      id: 'act-roundtrip-1',
      date: '2026-12-08',
      loggedAt: Date.now(),
      category: 'lari',
      name: 'Lari',
      durationMin: 35,
      distanceKm: 5.2,
      intensity: 'sedang',
      updatedAt: Date.now(),
      deletedAt: null,
    });

    await testDb.meals.put({
      id: 'meal-history-1',
      date: '2026-12-08',
      loggedAt: Date.now(),
      rawText: 'Nasi setengah + Ayam dada',
      status: 'ok',
      source: 'template',
      items: [
        {
          name: 'Ayam dada bakar',
          portion: 1,
          baseKcalMin: 200,
          baseKcalMax: 260,
          baseProteinG: 32,
          kcalMin: 200,
          kcalMax: 260,
          proteinG: 32,
        },
      ],
      updatedAt: Date.now(),
      deletedAt: null,
    });

    // Edit catalog food item -> historical meal MUST remain 32g protein!
    await testDb.foods.update('food-dada-bakar', { proteinG: 45, updatedAt: Date.now() });
    const historicalMeal = await testDb.meals.get('meal-history-1');
    expect(historicalMeal?.items[0].proteinG).toBe(32);

    // Export JSON
    const exportedJson = await exportDatabaseToJson(testDb);
    const preview = previewBackupImport(exportedJson);
    expect(preview.valid).toBe(true);
    expect(preview.summary?.weightDays).toBe(1);
    expect(preview.summary?.mealsCount).toBe(1);

    // Wipe database completely
    await testDb.weights.clear();
    await testDb.meals.clear();
    expect(await testDb.weights.count()).toBe(0);
    expect(await testDb.meals.count()).toBe(0);

    // Import back
    await applyBackupImport(preview.payload!, testDb);

    const restoredWeights = await testDb.weights.toArray();
    const restoredMeals = await testDb.meals.toArray();
    expect(restoredWeights).toHaveLength(1);
    expect(restoredWeights[0].kg).toBe(68.7);
    expect(restoredMeals).toHaveLength(1);
    expect(restoredMeals[0].items[0].proteinG).toBe(32);

    await testDb.delete();
  });

  it('rejects corrupted backup files safely', () => {
    const res = previewBackupImport('{"app":"OTHER","schemaVersion":1}');
    expect(res.valid).toBe(false);
    expect(res.error).toBeTruthy();
  });
});
