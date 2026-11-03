import { Document, Font, Page, StyleSheet, Text, View, type DocumentProps } from "@react-pdf/renderer";
import type { ReactNode } from "react";

Font.registerHyphenationCallback((w) => [w]);

export const colors = { ink: "#0B0B0D", body: "#2A2A30", muted: "#76767F", line: "#E2DFD8", ivory: "#F4F1EA", voltage: "#5466FF", champagne: "#D9B26A" };

export const styles = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 56, paddingHorizontal: 44, fontSize: 9.5, fontFamily: "Helvetica", color: colors.body, lineHeight: 1.4 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 },
  brand: { fontSize: 20, lineHeight: 1.15, marginBottom: 3, fontFamily: "Helvetica-Bold", letterSpacing: -0.5, color: colors.ink },
  eyebrow: { fontSize: 7, lineHeight: 1.3, letterSpacing: 1.6, textTransform: "uppercase", color: colors.muted, fontFamily: "Courier" },
  h1: { fontSize: 18, lineHeight: 1.15, marginBottom: 3, fontFamily: "Helvetica-Bold", color: colors.ink, textTransform: "uppercase", letterSpacing: -0.3 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", color: colors.ink, marginTop: 14, marginBottom: 6 },
  muted: { color: colors.muted },
  row: { flexDirection: "row" },
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10 },
  tableHead: { flexDirection: "row", backgroundColor: colors.ivory, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 5, paddingHorizontal: 6 },
  tableRow: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: colors.line, paddingVertical: 5, paddingHorizontal: 6 },
  th: { fontSize: 7, letterSpacing: 1.2, textTransform: "uppercase", color: colors.muted, fontFamily: "Courier" },
  right: { textAlign: "right" },
  bold: { fontFamily: "Helvetica-Bold", color: colors.ink },
  totals: { marginTop: 10, alignSelf: "flex-end", width: 230 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  grand: { borderTopWidth: 1, borderTopColor: colors.ink, marginTop: 4, paddingTop: 6, fontSize: 12, fontFamily: "Helvetica-Bold", color: colors.ink },
  footer: { position: "absolute", left: 44, right: 44, bottom: 24, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: colors.muted, borderTopWidth: 0.5, borderTopColor: colors.line, paddingTop: 8 },
});

export interface Company { name: string; legalName?: string; taxId?: string; address?: string; phone?: string; email?: string; website?: string }

export function BrandedDocument({ title, company, docTitle, docNumber, meta, children, footerNote }: { title: string; company: Company; docTitle: string; docNumber?: string; meta?: { label: string; value: string }[]; children: ReactNode; footerNote?: string } & Partial<DocumentProps>) {
  return (
    <Document title={title} author={company.name} producer="WiiEvent platform">
      <Page size="A4" style={styles.page}>
        <View style={styles.header} fixed>
          <View>
            <Text style={styles.brand}>WII EVENT</Text>
            <Text style={styles.eyebrow}>The Event Specialists</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.h1}>{docTitle}</Text>
            {docNumber ? <Text style={[styles.bold, { fontSize: 11 }]}>{docNumber}</Text> : null}
          </View>
        </View>
        <View style={[styles.row, { justifyContent: "space-between", marginBottom: 16 }]}>
          <View style={{ width: "48%" }}>
            <Text style={styles.eyebrow}>Issued by</Text>
            <Text style={styles.bold}>{company.legalName ?? company.name}</Text>
            {company.address ? <Text>{company.address}</Text> : null}
            {company.taxId ? <Text>MF: {company.taxId}</Text> : null}
            {company.phone ? <Text>{company.phone}</Text> : null}
            {company.email ? <Text>{company.email}</Text> : null}
          </View>
          {meta?.length ? (
            <View style={[styles.box, { width: "44%" }]}>
              {meta.map((m) => (
                <View key={m.label} style={[styles.row, { justifyContent: "space-between", marginBottom: 2 }]}>
                  <Text style={styles.eyebrow}>{m.label}</Text>
                  <Text style={styles.bold}>{m.value}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        {children}
        <View style={styles.footer} fixed>
          <Text>{footerNote ?? `${company.legalName ?? company.name}${company.website ? " · " + company.website : ""}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export interface LineRow { description: string; quantity: string; unit?: string; unitPrice: string; discount?: string; tax?: string; total: string }

export function LinesTable({ rows, currency, columns = ["description", "quantity", "unitPrice", "discount", "tax", "total"] }: { rows: LineRow[]; currency: string; columns?: (keyof LineRow)[] }) {
  const widths: Record<keyof LineRow, string> = { description: "40%", quantity: "10%", unit: "8%", unitPrice: "14%", discount: "10%", tax: "10%", total: "16%" };
  const labels: Record<keyof LineRow, string> = { description: "Description", quantity: "Qty", unit: "Unit", unitPrice: `Unit price (${currency})`, discount: "Discount", tax: "VAT", total: `Total (${currency})` };
  return (
    <View>
      <View style={styles.tableHead}>
        {columns.map((c) => <Text key={c} style={[styles.th, { width: widths[c] }, c !== "description" && c !== "unit" ? styles.right : {}]}>{labels[c]}</Text>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={styles.tableRow} wrap={false}>
          {columns.map((c) => <Text key={c} style={[{ width: widths[c] }, c !== "description" && c !== "unit" ? styles.right : {}]}>{r[c] ?? ""}</Text>)}
        </View>
      ))}
    </View>
  );
}

export function Totals({ rows, grand, currency }: { rows: { label: string; value: string }[]; grand: { label: string; value: string }; currency: string }) {
  return (
    <View style={styles.totals}>
      {rows.map((r) => (
        <View key={r.label} style={styles.totalRow}><Text style={styles.muted}>{r.label}</Text><Text>{r.value} {currency}</Text></View>
      ))}
      <View style={[styles.totalRow, styles.grand]}><Text>{grand.label}</Text><Text>{grand.value} {currency}</Text></View>
    </View>
  );
}
