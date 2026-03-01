/**
 * VisioService — VSDX file generation and parsing.
 *
 * Export: Builds a valid VSDX ZIP archive from VsmProject data.
 *   VSDX = ZIP containing XML files following Open Packaging Conventions.
 *   We generate the minimal required XML structure:
 *     - [Content_Types].xml
 *     - _rels/.rels
 *     - visio/document.xml
 *     - visio/pages/pages.xml
 *     - visio/pages/page1.xml (shapes go here)
 *     - visio/pages/_rels/pages.xml.rels
 *     - docProps/app.xml
 *
 * Import: Extracts shape data from an uploaded VSDX file.
 */

import JSZip from "jszip";
import {
  VsmProject,
  VsmCenter,
  VsmConnection,
  ActivityCenter,
  InventoryCenter,
  CustomerSupplierCenter,
  KaizenBurstCenter,
  VsmMetrics,
  CenterMetrics,
} from "../types";
import {
  VisioShape,
  VisioConnector,
  VisioShapeDataItem,
  canvasToVisio,
  visioToCanvas,
  VISIO_SHAPE_NAMES,
  VISIO_FILL_COLORS,
} from "./VisioTypes";

// =============================================================================
// VSDX EXPORT
// =============================================================================

/**
 * Generates a downloadable VSDX file from a VsmProject.
 */
export async function exportToVsdx(
  project: VsmProject,
  metrics?: VsmMetrics
): Promise<Blob> {
  const shapes = projectToVisioShapes(project, metrics);
  const connectors = projectToVisioConnectors(project, shapes);

  const zip = new JSZip();

  // [Content_Types].xml
  zip.file("[Content_Types].xml", buildContentTypes());

  // _rels/.rels
  zip.file("_rels/.rels", buildRootRels());

  // docProps/app.xml
  zip.file("docProps/app.xml", buildAppXml(project.name));

  // visio/document.xml
  zip.file("visio/document.xml", buildDocumentXml());

  // visio/pages/pages.xml
  zip.file("visio/pages/pages.xml", buildPagesXml());

  // visio/pages/_rels/pages.xml.rels
  zip.file("visio/pages/_rels/pages.xml.rels", buildPagesRels());

  // visio/pages/page1.xml — the main page with all shapes
  zip.file("visio/pages/page1.xml", buildPageXml(shapes, connectors));

  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.ms-visio.drawing" });
}

/**
 * Triggers a browser download of the VSDX blob.
 */
export function downloadVsdx(blob: Blob, projectName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = `${projectName.replace(/\s+/g, "_")}_VSM_${new Date().toISOString().slice(0, 10)}.vsdx`;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// =============================================================================
// VSDX IMPORT
// =============================================================================

/**
 * Parses an uploaded VSDX file and extracts shape data.
 * Returns partial center data that can be merged into a VsmProject.
 */
export async function importFromVsdx(
  file: File
): Promise<{ shapes: VisioShape[]; connectors: VisioConnector[] }> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  // Find the first page XML
  const pageFile = zip.file("visio/pages/page1.xml") || zip.file("visio/pages/Page1.xml");
  if (!pageFile) {
    throw new Error("No page found in VSDX file. The file may be empty or corrupt.");
  }

  const pageXml = await pageFile.async("string");
  const parser = new DOMParser();
  const doc = parser.parseFromString(pageXml, "text/xml");

  const shapes: VisioShape[] = [];
  const connectors: VisioConnector[] = [];

  const shapeElements = doc.querySelectorAll("Shape");
  for (const el of shapeElements) {
    const typeAttr = el.getAttribute("Type");
    const id = parseInt(el.getAttribute("ID") || "0", 10);
    const name = el.getAttribute("Name") || `Shape.${id}`;
    const masterAttr = el.getAttribute("Master");

    // Extract text
    const textEl = el.querySelector("Text");
    const text = textEl?.textContent?.trim() || "";

    // Extract geometry from Cell elements
    const pinX = getCellValue(el, "PinX") || 0;
    const pinY = getCellValue(el, "PinY") || 0;
    const width = getCellValue(el, "Width") || 1;
    const height = getCellValue(el, "Height") || 0.75;

    // Extract fill color
    const fillColor = getCellFormula(el, "FillForegnd");

    // Extract shape data items
    const dataItems = extractShapeData(el);

    if (typeAttr === "Shape" || !typeAttr) {
      shapes.push({
        id,
        masterId: masterAttr ? parseInt(masterAttr, 10) : undefined,
        name,
        text,
        geometry: { pinX, pinY, width, height },
        dataItems,
        fillColor: fillColor || undefined,
      });
    }

    // Check if it's a connector (1D shape)
    const beginX = getCellValue(el, "BeginX");
    const endX = getCellValue(el, "EndX");
    if (beginX !== null && endX !== null) {
      // It's a connector — extract endpoints
      const glueFromEl = el.querySelector('Connection[NameU="BeginX"]');
      const glueToEl = el.querySelector('Connection[NameU="EndX"]');
      // For now, store as a connector with placeholder IDs
      connectors.push({
        id,
        name,
        fromShapeId: 0, // Would need GlueInfo to resolve
        toShapeId: 0,
        text,
      });
    }
  }

  return { shapes, connectors };
}

// =============================================================================
// PROJECT → VISIO SHAPE CONVERSION
// =============================================================================

function projectToVisioShapes(project: VsmProject, metrics?: VsmMetrics): VisioShape[] {
  return project.centers.map((center, index) => {
    const geo = canvasToVisio(
      center.position.x,
      center.position.y,
      center.size.width,
      center.size.height
    );

    const dataItems = centerToShapeDataItems(center, metrics?.centerMetrics[center.id]);

    return {
      id: index + 1,
      name: `${VISIO_SHAPE_NAMES[center.type]}.${index + 1}`,
      text: center.label,
      geometry: geo,
      dataItems,
      fillColor: VISIO_FILL_COLORS[center.type],
    };
  });
}

function projectToVisioConnectors(project: VsmProject, shapes: VisioShape[]): VisioConnector[] {
  // Build center ID → Visio shape ID map
  const centerIdToShapeId: Record<string, number> = {};
  project.centers.forEach((c, i) => {
    centerIdToShapeId[c.id] = i + 1;
  });

  return project.connections.map((conn, index) => ({
    id: shapes.length + index + 1,
    name: `Connector.${index + 1}`,
    fromShapeId: centerIdToShapeId[conn.fromCenterId] || 0,
    toShapeId: centerIdToShapeId[conn.toCenterId] || 0,
    text: conn.label,
  }));
}

function centerToShapeDataItems(center: VsmCenter, metrics?: CenterMetrics): VisioShapeDataItem[] {
  const items: VisioShapeDataItem[] = [
    { label: "PharmFMEA ID", value: center.id, type: "string" },
    { label: "Type", value: center.type, type: "string" },
    { label: "Operation Tag", value: center.operationTag || "", type: "string" },
  ];

  // Variable values
  for (const [key, val] of Object.entries(center.variables)) {
    items.push({
      label: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      value: String(val),
      type: "number",
      format: "0.##",
    });
  }

  // Type-specific fields
  if (center.type === "activity") {
    const ac = center as ActivityCenter;
    items.push(
      { label: "Line Type", value: ac.lineType, type: "string" },
      { label: "Pharma Type", value: ac.pharmaType, type: "string" },
      { label: "Operators", value: String(ac.operators), type: "number" },
      { label: "Equipment Count", value: String(ac.equipmentCount), type: "number" },
      { label: "Shifts", value: String(ac.shifts), type: "number" },
      { label: "Reliability", value: String(ac.reliability), type: "number", format: "0.0%" },
      { label: "Quality Rate", value: String(ac.qualityRate), type: "number", format: "0.0%" }
    );
  } else if (center.type === "inventory") {
    const ic = center as InventoryCenter;
    items.push(
      { label: "Quantity", value: String(ic.quantity), type: "number" },
      { label: "Days of Supply", value: String(ic.daysOfSupply), type: "number" }
    );
  } else if (center.type === "customer_supplier") {
    const cs = center as CustomerSupplierCenter;
    items.push(
      { label: "Role", value: cs.role, type: "string" },
      { label: "Demand Rate", value: String(cs.demandRate), type: "number" },
      { label: "Demand Period", value: cs.demandPeriod, type: "string" }
    );
  }

  // Calculated metrics
  if (metrics) {
    items.push(
      { label: "Equipment Time (calc)", value: String(Math.round(metrics.equipmentTime * 100) / 100), type: "number" },
      { label: "OEE (calc)", value: String(Math.round(metrics.oee * 10000) / 100), type: "number", format: "0.0%" },
      { label: "Utilization (calc)", value: String(Math.round(metrics.utilization * 10000) / 100), type: "number", format: "0.0%" },
      { label: "Bottleneck", value: metrics.isBottleneck ? "Yes" : "No", type: "string" }
    );
  }

  return items;
}

// =============================================================================
// XML BUILDERS — Generate the VSDX XML structure
// =============================================================================

function buildContentTypes(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/visio/document.xml" ContentType="application/vnd.ms-visio.drawing.main+xml"/>
  <Override PartName="/visio/pages/pages.xml" ContentType="application/vnd.ms-visio.pages+xml"/>
  <Override PartName="/visio/pages/page1.xml" ContentType="application/vnd.ms-visio.page+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
}

function buildRootRels(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.microsoft.com/visio/2010/relationships/document" Target="visio/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
}

function buildAppXml(title: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>PharmFMEA-VSM</Application>
  <AppVersion>1.0.0</AppVersion>
  <Template>Value Stream Map</Template>
</Properties>`;
}

function buildDocumentXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<VisioDocument xmlns="http://schemas.microsoft.com/office/visio/2012/main"
               xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <DocumentProperties>
    <Creator>PharmFMEA-VSM</Creator>
    <Description>Value Stream Map exported from PharmFMEA-VSM</Description>
  </DocumentProperties>
  <DocumentSettings/>
</VisioDocument>`;
}

function buildPagesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Pages xmlns="http://schemas.microsoft.com/office/visio/2012/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <Page ID="0" Name="VSM" NameU="VSM">
    <Rel r:id="rId1"/>
  </Page>
</Pages>`;
}

function buildPagesRels(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.microsoft.com/visio/2010/relationships/page" Target="page1.xml"/>
</Relationships>`;
}

function buildPageXml(shapes: VisioShape[], connectors: VisioConnector[]): string {
  const shapeXmls = shapes.map((s) => buildShapeXml(s)).join("\n");
  const connectorXmls = connectors.map((c) => buildConnectorXml(c)).join("\n");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<PageContents xmlns="http://schemas.microsoft.com/office/visio/2012/main">
  <Shapes>
${shapeXmls}
${connectorXmls}
  </Shapes>
</PageContents>`;
}

function buildShapeXml(shape: VisioShape): string {
  const { pinX, pinY, width, height } = shape.geometry;

  // Build shape data section
  let dataSection = "";
  if (shape.dataItems.length > 0) {
    const rows = shape.dataItems
      .map(
        (item, idx) =>
          `        <Row IX="${idx}" N="Prop.Row_${idx}">
          <Cell N="Label" V="${escapeXml(item.label)}"/>
          <Cell N="Value" V="${escapeXml(item.value)}"/>
          <Cell N="Type" V="${item.type === "number" ? "2" : "0"}"/>
          <Cell N="Format" V="${escapeXml(item.format || "")}"/>
          <Cell N="Invisible" V="0"/>
        </Row>`
      )
      .join("\n");
    dataSection = `      <Section N="Property">\n${rows}\n      </Section>`;
  }

  // Fill color
  const fillCell = shape.fillColor
    ? `      <Cell N="FillForegnd" V="${shape.fillColor}"/>`
    : "";

  return `    <Shape ID="${shape.id}" Type="Shape" NameU="${escapeXml(shape.name)}">
      <Cell N="PinX" V="${pinX}"/>
      <Cell N="PinY" V="${pinY}"/>
      <Cell N="Width" V="${width}"/>
      <Cell N="Height" V="${height}"/>
      <Cell N="LocPinX" V="${width / 2}"/>
      <Cell N="LocPinY" V="${height / 2}"/>
${fillCell}
      <Section N="Geometry" IX="0">
        <Row T="MoveTo" IX="1">
          <Cell N="X" V="0"/>
          <Cell N="Y" V="0"/>
        </Row>
        <Row T="LineTo" IX="2">
          <Cell N="X" V="${width}"/>
          <Cell N="Y" V="0"/>
        </Row>
        <Row T="LineTo" IX="3">
          <Cell N="X" V="${width}"/>
          <Cell N="Y" V="${height}"/>
        </Row>
        <Row T="LineTo" IX="4">
          <Cell N="X" V="0"/>
          <Cell N="Y" V="${height}"/>
        </Row>
        <Row T="LineTo" IX="5">
          <Cell N="X" V="0"/>
          <Cell N="Y" V="0"/>
        </Row>
      </Section>
${dataSection}
      <Text>${escapeXml(shape.text)}</Text>
    </Shape>`;
}

function buildConnectorXml(conn: VisioConnector): string {
  return `    <Shape ID="${conn.id}" Type="Shape" NameU="${escapeXml(conn.name)}">
      <Cell N="BeginX" V="0"/>
      <Cell N="BeginY" V="0"/>
      <Cell N="EndX" V="1"/>
      <Cell N="EndY" V="0"/>
      <Cell N="ShapeRouteStyle" V="1"/>
      <Cell N="ConFixedCode" V="6"/>
      <Cell N="LayMember" V="1"/>
      <Section N="Connection" IX="0">
        <Row IX="0">
          <Cell N="X" V="0"/>
          <Cell N="Y" V="0"/>
          <Cell N="DirX" V="0"/>
          <Cell N="DirY" V="0"/>
          <Cell N="Type" V="0"/>
        </Row>
      </Section>
${conn.text ? `      <Text>${escapeXml(conn.text)}</Text>` : ""}
    </Shape>`;
}

// =============================================================================
// XML PARSING HELPERS
// =============================================================================

function getCellValue(el: Element, cellName: string): number | null {
  const cell = el.querySelector(`Cell[N="${cellName}"]`);
  if (!cell) return null;
  const v = cell.getAttribute("V");
  return v ? parseFloat(v) : null;
}

function getCellFormula(el: Element, cellName: string): string | null {
  const cell = el.querySelector(`Cell[N="${cellName}"]`);
  if (!cell) return null;
  return cell.getAttribute("V") || cell.getAttribute("F") || null;
}

function extractShapeData(el: Element): VisioShapeDataItem[] {
  const items: VisioShapeDataItem[] = [];
  const propSection = el.querySelector('Section[N="Property"]');
  if (!propSection) return items;

  const rows = propSection.querySelectorAll("Row");
  for (const row of rows) {
    const label = row.querySelector('Cell[N="Label"]')?.getAttribute("V") || "";
    const value = row.querySelector('Cell[N="Value"]')?.getAttribute("V") || "";
    const typeVal = row.querySelector('Cell[N="Type"]')?.getAttribute("V") || "0";
    const format = row.querySelector('Cell[N="Format"]')?.getAttribute("V") || "";

    items.push({
      label,
      value,
      type: typeVal === "2" ? "number" : "string",
      format: format || undefined,
    });
  }

  return items;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
