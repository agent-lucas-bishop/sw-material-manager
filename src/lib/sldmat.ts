import { Material, MaterialProperty } from './types';

let idCounter = 0;
const genId = () => `mat_${Date.now()}_${idCounter++}`;

/**
 * Parse a .sldmat XML string into materials.
 * SolidWorks .sldmat files are XML with structure like:
 * <mstns:materials>
 *   <mstns:metadata>...</mstns:metadata>
 *   <mstns:classification name="...">
 *     <mstns:material name="..." description="...">
 *       <mstns:shaders>...</mstns:shaders>
 *       <mstns:custom>...</mstns:custom>
 *       <mstns:physicalproperties>
 *         <mstns:EX><mstns:value>...</mstns:value></mstns:EX>
 *         ...
 *       </mstns:physicalproperties>
 *     </mstns:material>
 *   </mstns:classification>
 * </mstns:materials>
 *
 * We need to handle both namespaced and non-namespaced variants.
 */
export function parseSldmat(xml: string): { materials: Material[]; rawXml: string } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  const materials: Material[] = [];

  // Find all material elements (handle namespace variants)
  const matEls = findElements(doc, 'material');

  for (const matEl of matEls) {
    const name = matEl.getAttribute('name') || 'Unnamed';
    const desc = matEl.getAttribute('description') || '';
    
    // Get category from parent classification
    let category = 'Uncategorized';
    const parent = matEl.parentElement;
    if (parent && localName(parent) === 'classification') {
      category = parent.getAttribute('name') || 'Uncategorized';
    }

    const properties: Record<string, MaterialProperty> = {};

    // Find physicalproperties or properties child
    const propsEl = findElement(matEl, 'physicalproperties') || findElement(matEl, 'properties');
    if (propsEl) {
      for (const child of Array.from(propsEl.children)) {
        const propName = localName(child);
        const valueEl = findElement(child, 'value');
        const val = valueEl?.textContent?.trim() || child.textContent?.trim() || '';
        const unit = child.getAttribute('unit') || valueEl?.getAttribute('unit') || '';
        properties[propName] = { name: propName, value: val, unit };
      }
    }

    // Collect raw attrs
    const rawAttrs: Record<string, string> = {};
    for (const attr of Array.from(matEl.attributes)) {
      rawAttrs[attr.name] = attr.value;
    }

    materials.push({ id: genId(), name, description: desc, category, properties, rawAttrs });
  }

  return { materials, rawXml: xml };
}

function localName(el: Element): string {
  return el.localName || el.nodeName.split(':').pop() || '';
}

function findElements(parent: Document | Element, local: string): Element[] {
  const results: Element[] = [];
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (localName(all[i]) === local) results.push(all[i]);
  }
  return results;
}

function findElement(parent: Element, local: string): Element | null {
  for (const child of Array.from(parent.children)) {
    if (localName(child) === local) return child;
    const found = findElement(child, local);
    if (found) return found;
  }
  return null;
}

/**
 * Generate .sldmat XML from materials array.
 */
export function generateSldmat(materials: Material[]): string {
  const categories = new Map<string, Material[]>();
  for (const m of materials) {
    const cat = m.category || 'Custom';
    if (!categories.has(cat)) categories.set(cat, []);
    categories.get(cat)!.push(m);
  }

  let xml = `<?xml version="1.0" encoding="utf-8"?>\n`;
  xml += `<mstns:materials xmlns:mstns="http://www.solidworks.com/sldmaterials" xmlns:msdata="urn:schemas-microsoft-com:xml-msdata" version="2008.03">\n`;
  xml += `  <mstns:metadata>\n    <mstns:datatype>library</mstns:datatype>\n  </mstns:metadata>\n`;

  for (const [catName, mats] of Array.from(categories.entries())) {
    xml += `  <mstns:classification name="${escXml(catName)}">\n`;
    for (const mat of mats) {
      xml += `    <mstns:material name="${escXml(mat.name)}" description="${escXml(mat.description)}"`;
      // preserve extra raw attrs
      if (mat.rawAttrs) {
        for (const [k, v] of Object.entries(mat.rawAttrs)) {
          if (k !== 'name' && k !== 'description') xml += ` ${k}="${escXml(v)}"`;
        }
      }
      xml += `>\n`;
      xml += `      <mstns:shaders/>\n`;
      xml += `      <mstns:custom/>\n`;
      xml += `      <mstns:physicalproperties>\n`;
      for (const [key, prop] of Object.entries(mat.properties)) {
        xml += `        <mstns:${escXml(key)}`;
        if (prop.unit) xml += ` unit="${escXml(prop.unit)}"`;
        xml += `>\n`;
        xml += `          <mstns:value>${escXml(prop.value)}</mstns:value>\n`;
        xml += `        </mstns:${escXml(key)}>\n`;
      }
      xml += `      </mstns:physicalproperties>\n`;
      xml += `    </mstns:material>\n`;
    }
    xml += `  </mstns:classification>\n`;
  }

  xml += `</mstns:materials>\n`;
  return xml;
}

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Parse CSV into materials. Expected columns: name, description, category, then property columns.
 */
export function parseCsv(csv: string): Material[] {
  const lines = csv.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]);
  const materials: Material[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const nameIdx = headers.findIndex(h => h.toLowerCase() === 'name');
    const descIdx = headers.findIndex(h => h.toLowerCase() === 'description');
    const catIdx = headers.findIndex(h => h.toLowerCase() === 'category');

    const name = nameIdx >= 0 ? cols[nameIdx] || '' : `Material ${i}`;
    const desc = descIdx >= 0 ? cols[descIdx] || '' : '';
    const cat = catIdx >= 0 ? cols[catIdx] || '' : 'Imported';

    const properties: Record<string, MaterialProperty> = {};
    for (let j = 0; j < headers.length; j++) {
      if (j === nameIdx || j === descIdx || j === catIdx) continue;
      if (cols[j] && cols[j].trim()) {
        properties[headers[j]] = { name: headers[j], value: cols[j].trim() };
      }
    }

    materials.push({ id: genId(), name, description: desc, category: cat, properties });
  }

  return materials;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else current += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { result.push(current); current = ''; }
      else current += ch;
    }
  }
  result.push(current);
  return result;
}
