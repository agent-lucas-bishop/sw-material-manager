export interface MaterialProperty {
  name: string;
  value: string;
  unit?: string;
}

export interface Material {
  id: string;
  name: string;
  description: string;
  category: string;
  properties: Record<string, MaterialProperty>;
  // raw XML attributes for round-trip fidelity
  rawAttrs?: Record<string, string>;
}

export type SortDir = 'asc' | 'desc';
export type SortConfig = { key: string; dir: SortDir } | null;

// Well-known SolidWorks material property keys
export const PROPERTY_KEYS = [
  'EX',   // Elastic Modulus
  'NUXY', // Poisson's Ratio
  'GXY',  // Shear Modulus
  'DENS', // Mass Density
  'SIGXT',// Tensile Strength
  'SIGYLD',// Yield Strength
  'ALPX', // Thermal Expansion Coefficient
  'KX',   // Thermal Conductivity
  'C',    // Specific Heat
] as const;

export const PROPERTY_LABELS: Record<string, string> = {
  EX: 'Elastic Modulus (Pa)',
  NUXY: "Poisson's Ratio",
  GXY: 'Shear Modulus (Pa)',
  DENS: 'Density (kg/m³)',
  SIGXT: 'Tensile Strength (Pa)',
  SIGYLD: 'Yield Strength (Pa)',
  ALPX: 'Thermal Expansion (1/K)',
  KX: 'Thermal Conductivity (W/mK)',
  C: 'Specific Heat (J/kgK)',
};
