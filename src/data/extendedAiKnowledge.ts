import { Ingredient } from '../types';
import { AI_FEED_KNOWLEDGE_BASE } from './sheet1Ingredients';

export const EXTENDED_AI_KNOWLEDGE: Record<string, Partial<Ingredient>> = {
  ...AI_FEED_KNOWLEDGE_BASE,
  'tepung ikan': { energy: 2850, protein: 58.5, fat: 8.5, fiber: 1.0, pati: 0, moisture: 8.0, dryMatter: 92.0, ash: 22.0, calcium: 5.5, phosphorus: 3.2, phosAvailable: 3.2, sodium: 0.8, chloride: 0.9, lysine: 4.4, methionine: 1.6, threonine: 2.3, tryptophan: 0.6 },
  'ikan': { energy: 2850, protein: 58.5, fat: 8.5, fiber: 1.0, pati: 0, moisture: 8.0, dryMatter: 92.0, ash: 22.0, calcium: 5.5, phosphorus: 3.2, phosAvailable: 3.2, sodium: 0.8, chloride: 0.9, lysine: 4.4, methionine: 1.6, threonine: 2.3, tryptophan: 0.6 },
  'bungkil sawit': { energy: 1950, protein: 15.5, fat: 7.2, fiber: 16.5, pati: 12.0, moisture: 9.5, dryMatter: 90.5, ash: 4.5, calcium: 0.35, phosphorus: 0.55, phosAvailable: 0.22, sodium: 0.03, chloride: 0.08, lysine: 0.52, methionine: 0.31, threonine: 0.48, tryptophan: 0.16 },
  'pkm': { energy: 1950, protein: 15.5, fat: 7.2, fiber: 16.5, pati: 12.0, moisture: 9.5, dryMatter: 90.5, ash: 4.5, calcium: 0.35, phosphorus: 0.55, phosAvailable: 0.22, sodium: 0.03, chloride: 0.08, lysine: 0.52, methionine: 0.31, threonine: 0.48, tryptophan: 0.16 },
  'maggot': { energy: 3200, protein: 42.0, fat: 28.0, fiber: 7.5, pati: 0, moisture: 8.0, dryMatter: 92.0, ash: 9.0, calcium: 2.4, phosphorus: 0.95, phosAvailable: 0.95, sodium: 0.15, chloride: 0.22, lysine: 2.65, methionine: 0.85, threonine: 1.65, tryptophan: 0.55 },
  'bsf': { energy: 3200, protein: 42.0, fat: 28.0, fiber: 7.5, pati: 0, moisture: 8.0, dryMatter: 92.0, ash: 9.0, calcium: 2.4, phosphorus: 0.95, phosAvailable: 0.95, sodium: 0.15, chloride: 0.22, lysine: 2.65, methionine: 0.85, threonine: 1.65, tryptophan: 0.55 },
  'azolla': { energy: 1800, protein: 23.5, fat: 3.5, fiber: 14.5, pati: 8.5, moisture: 10.0, dryMatter: 90.0, ash: 16.0, calcium: 1.6, phosphorus: 0.65, phosAvailable: 0.35, sodium: 0.25, chloride: 0.30, lysine: 1.15, methionine: 0.38, threonine: 0.85, tryptophan: 0.28 },
  'kelor': { energy: 2100, protein: 26.5, fat: 5.5, fiber: 9.5, pati: 14.0, moisture: 8.5, dryMatter: 91.5, ash: 11.5, calcium: 2.1, phosphorus: 0.45, phosAvailable: 0.30, sodium: 0.18, chloride: 0.25, lysine: 1.45, methionine: 0.42, threonine: 1.10, tryptophan: 0.35 },
  'pollard': { energy: 2300, protein: 15.0, fat: 4.0, fiber: 8.5, pati: 35.0, moisture: 12.0, dryMatter: 88.0, ash: 5.0, calcium: 0.12, phosphorus: 0.95, phosAvailable: 0.25, sodium: 0.05, chloride: 0.08, lysine: 0.62, methionine: 0.24, threonine: 0.48, tryptophan: 0.18 },
  'polar': { energy: 2300, protein: 15.0, fat: 4.0, fiber: 8.5, pati: 35.0, moisture: 12.0, dryMatter: 88.0, ash: 5.0, calcium: 0.12, phosphorus: 0.95, phosAvailable: 0.25, sodium: 0.05, chloride: 0.08, lysine: 0.62, methionine: 0.24, threonine: 0.48, tryptophan: 0.18 },
  'singkong': { energy: 3100, protein: 2.5, fat: 0.8, fiber: 3.5, pati: 72.0, moisture: 13.0, dryMatter: 87.0, ash: 2.5, calcium: 0.15, phosphorus: 0.12, phosAvailable: 0.05, sodium: 0.02, chloride: 0.04, lysine: 0.08, methionine: 0.04, threonine: 0.07, tryptophan: 0.02 },
  'gaplek': { energy: 3100, protein: 2.5, fat: 0.8, fiber: 3.5, pati: 72.0, moisture: 13.0, dryMatter: 87.0, ash: 2.5, calcium: 0.15, phosphorus: 0.12, phosAvailable: 0.05, sodium: 0.02, chloride: 0.04, lysine: 0.08, methionine: 0.04, threonine: 0.07, tryptophan: 0.02 },
  'bekatul': { energy: 2700, protein: 12.0, fat: 13.0, fiber: 8.5, pati: 32.0, moisture: 11.0, dryMatter: 89.0, ash: 9.5, calcium: 0.35, phosphorus: 1.45, phosAvailable: 0.15, sodium: 0.02, chloride: 0.05, lysine: 0.45, methionine: 0.22, threonine: 0.35, tryptophan: 0.12 },
  'tepung bulu': { energy: 2900, protein: 82.0, fat: 4.5, fiber: 1.5, pati: 0, moisture: 7.0, dryMatter: 93.0, ash: 4.0, calcium: 0.35, phosphorus: 0.40, phosAvailable: 0.30, sodium: 0.25, chloride: 0.30, lysine: 1.85, methionine: 0.65, threonine: 3.85, tryptophan: 0.55 },
  'kapur': { energy: 0, protein: 0, fat: 0, fiber: 0, pati: 0, moisture: 1.0, dryMatter: 99.0, ash: 99.0, calcium: 38.0, phosphorus: 0, phosAvailable: 0, sodium: 0.05, chloride: 0, lysine: 0, methionine: 0, threonine: 0, tryptophan: 0 }
};

