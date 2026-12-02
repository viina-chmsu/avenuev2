import express from 'express';
import PDFDocument from 'pdfkit';
import { reportsRepo, auditRepo } from '../db/repository.js';
import { authenticateToken, requireRoles, requirePermission } from '../middleware/auth.js';
import {
  ROLES,
  ANALYTICS_ROLES,
  REVIEWER_ROLES,
  PERMISSIONS,
  REPORT_FORMATS,
  REPORT_TYPES,
  SCHEDULE_FREQUENCIES,
  BUSINESS_RULES,
} from '../../shared/constants.js';

const router = express.Router();

/**
 * GET /api/reports
 * List generated reports and scheduled reports.
 * Respects RA 10173 privacy for University Admin (redacts individual staff name).
 */
router.get('/', authenticateToken, requireRoles(...ANALYTICS_ROLES), (req, res) => {
  const isUnivAdmin = req.user.role === ROLES.UNIVERSITY_ADMIN;

  const reports = reportsRepo.listReports().map((r) => ({
    ...r,
    generatedByDisplay: isUnivAdmin
      ? `${r.generatedByRole || 'Authorized Staff'} (Redacted - RA 10173)`
      : `${r.generatedByName || 'System'} (${r.generatedByRole || 'Staff'})`,
  }));

  const scheduledReports = reportsRepo.listScheduledReports().map((s) => ({
    ...s,
    createdByDisplay: isUnivAdmin
      ? `${s.createdByRole || 'Authorized Staff'} (Redacted)`
      : `${s.createdByName || 'System'} (${s.createdByRole || 'Staff'})`,
  }));

  return res.json({ reports, scheduledReports });
});

/**
 * POST /api/reports/generate
 * Generate a new report record, log in audit_log, and optionally create a recurring schedule.
 */
router.post(
  '/generate',
  authenticateToken,
  requireRoles(...ANALYTICS_ROLES),
  requirePermission(PERMISSIONS.GENERATE_REPORTS),
  (req, res) => {
    const {
      name,
      type = REPORT_TYPES[0],
      startDate = '',
      endDate = '',
      venueId = 'all',
      rsoType = 'all',
      status = 'all',
      format = REPORT_FORMATS.PDF,
      scheduleFrequency = SCHEDULE_FREQUENCIES.NONE,
    } = req.body;

    if (startDate && endDate && String(startDate) > String(endDate)) {
      return res.status(400).json({ error: 'Start date cannot be after end date.' });
    }

    const cleanFormat = format === REPORT_FORMATS.CSV ? REPORT_FORMATS.CSV : REPORT_FORMATS.PDF;
    const reportName =
      name && String(name).trim()
        ? String(name).trim()
        : `${type} (${startDate || 'All Dates'} to ${endDate || 'Present'})`;

    const filtersJson = JSON.stringify({
      startDate: startDate || '',
      endDate: endDate || '',
      venueId,
      rsoType,
      status,
    });

    const newReportId = reportsRepo.createReport({
      name: reportName,
      type: String(type),
      generatedBy: req.user.id,
      filtersJson,
      format: cleanFormat,
    });
    auditRepo.log(req.user.id, `Generated ${cleanFormat} report #${newReportId}: "${reportName}"`);

    let createdScheduleId = null;
    if (
      scheduleFrequency === SCHEDULE_FREQUENCIES.WEEKLY ||
      scheduleFrequency === SCHEDULE_FREQUENCIES.MONTHLY
    ) {
      const nextDate = new Date();
      if (scheduleFrequency === SCHEDULE_FREQUENCIES.WEEKLY) {
        nextDate.setDate(nextDate.getDate() + 7);
      } else {
        nextDate.setMonth(nextDate.getMonth() + 1);
      }
      const nextRunStr = nextDate.toISOString().slice(0, 10);
      createdScheduleId = reportsRepo.createSchedule({
        reportType: String(type),
        frequency: scheduleFrequency,
        nextRun: nextRunStr,
        createdBy: req.user.id,
      });
      auditRepo.log(
        req.user.id,
        `Scheduled recurring ${scheduleFrequency} report for "${type}" (Next run: ${nextRunStr})`
      );
    }

    return res.status(201).json({
      id: newReportId,
      scheduledId: createdScheduleId,
      message: 'Report generated and logged successfully.',
    });
  }
);

/**
 * DELETE /api/reports/schedules/:id
 * Remove a recurring report schedule.
 */
router.delete(
  '/schedules/:id',
  authenticateToken,
  requireRoles(...REVIEWER_ROLES),
  (req, res) => {
    const scheduleId = Number(req.params.id);
    reportsRepo.deleteSchedule(scheduleId);
    auditRepo.log(req.user.id, `Cancelled scheduled report #${scheduleId}`);
    return res.json({ message: 'Scheduled report removed.' });
  }
);

/**
 * GET /api/reports/:id/download
 * Stream the report as a PDF (via pdfkit) or CSV file and record the export in audit_log.
 */
router.get('/:id/download', authenticateToken, requireRoles(...ANALYTICS_ROLES), (req, res) => {
  const reportId = Number(req.params.id);
  const report = reportsRepo.findById(reportId);

  if (!report) {
    return res.status(404).json({ error: 'Report not found.' });
  }

  const dataset = reportsRepo.getReportDataset(report.filters_json, req.user.role);
  const safeFilename = report.name.replace(/[^a-zA-Z0-9_-]/g, '_');

  auditRepo.log(
    req.user.id,
    `Exported/Downloaded ${report.format} report #${report.id} ("${report.name}")`
  );

  if (report.format === REPORT_FORMATS.CSV) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.csv"`);

    const lines = [];
    lines.push(`"A-VENUE V2 - ADAMSON UNIVERSITY VENUE RESERVATION & ANALYTICS SYSTEM"`);
    lines.push(`"Report Name","${report.name.replace(/"/g, '""')}"`);
    lines.push(`"Report Type","${report.type}"`);
    lines.push(`"Generated At","${report.generated_at}"`);
    lines.push(
      `"Total Reservations","${dataset.summary.total}","Approval Rate","${dataset.summary.approvalRate}","Denial Rate","${dataset.summary.denialRate}"`
    );
    lines.push('');

    lines.push('"--- VENUE UTILIZATION SUMMARY ---"');
    lines.push(
      '"Venue Name","Capacity","Total Bookings","Approved","Denied","Pending","Approved Booked Hours"'
    );
    if (dataset.venueSummary.length === 0) {
      lines.push('"No venue records found for the selected filters"');
    } else {
      for (const v of dataset.venueSummary) {
        lines.push(
          `"${v.venueName}","${v.capacity}","${v.totalBookings}","${v.approvedCount || 0}","${v.deniedCount || 0}","${v.pendingCount || 0}","${v.approvedHours || 0}"`
        );
      }
    }
    lines.push('');

    lines.push('"--- RSO ACTIVITY BREAKDOWN ---"');
    lines.push('"Organization Name","RSO Type","Total Requests","Approved","Denied","Pending"');
    if (dataset.rsoSummary.length === 0) {
      lines.push('"No RSO reservations found for the selected filters"');
    } else {
      for (const r of dataset.rsoSummary) {
        lines.push(
          `"${r.rsoName.replace(/"/g, '""')}","${r.rsoType}","${r.totalRequests}","${r.approvedCount || 0}","${r.deniedCount || 0}","${r.pendingCount || 0}"`
        );
      }
    }

    if (!dataset.isPrivacyRedacted && report.type === REPORT_TYPES[1]) {
      lines.push('');
      lines.push('"--- RESERVATION ACTIVITY LOG ---"');
      lines.push(
        '"ID","Event Date","Time Slot","Venue","Organization","RSO Type","Event Title","Status"'
      );
      for (const row of dataset.rows) {
        lines.push(
          `"${row.id}","${row.eventDate}","${row.startTime}-${row.endTime}","${row.venueName}","${row.rsoName.replace(/"/g, '""')}","${row.rsoType}","${row.eventTitle.replace(/"/g, '""')}","${row.status}"`
        );
      }
    }

    return res.send(lines.join('\r\n'));
  }

  // PDF Generation using PDFKit
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.pdf"`);

  const doc = new PDFDocument({ margin: 45, size: 'A4' });
  doc.pipe(res);

  doc.rect(0, 0, doc.page.width, 82).fill('#0038A8');
  doc
    .fillColor('#FFFFFF')
    .fontSize(18)
    .font('Helvetica-Bold')
    .text('ADAMSON UNIVERSITY — A-VENUE V2', 45, 24);
  doc
    .fontSize(10)
    .font('Helvetica')
    .text('Online Venue Reservation System | Descriptive Analytics & Official Report', 45, 48);

  doc.moveDown(2.5);
  doc.fillColor('#0F172A').fontSize(15).font('Helvetica-Bold').text(report.name, 45, 100);

  doc
    .fontSize(9.5)
    .font('Helvetica')
    .fillColor('#475569')
    .text(`Report Category: ${report.type}`, 45, 122)
    .text(`Generated Timestamp: ${new Date(report.generated_at).toLocaleString()}`, 45, 136)
    .text(
      `Filters Applied: Date Range (${dataset.filters.startDate || 'All'} to ${dataset.filters.endDate || 'All'}) | Venue: ${dataset.filters.venueId || 'All'} | RSO Type: ${dataset.filters.rsoType || 'All'}`,
      45,
      150
    )
    .text(
      'Data Privacy Compliance: Republic Act No. 10173 (Aggregated Institutional Metrics — No Personal Officer PII Disclosed)',
      45,
      164
    );

  const boxTop = 190;
  const boxes = [
    { label: 'Total Reservations', value: String(dataset.summary.total) },
    {
      label: 'Approved Bookings',
      value: `${dataset.summary.approved} (${dataset.summary.approvalRate})`,
    },
    { label: 'Denied Requests', value: `${dataset.summary.denied} (${dataset.summary.denialRate})` },
    { label: 'Pending Review', value: String(dataset.summary.pending) },
  ];

  boxes.forEach((b, idx) => {
    const x = 45 + idx * 128;
    doc.roundedRect(x, boxTop, 120, 48, 4).fillAndStroke('#F1F5F9', '#CBD5E1');
    doc.fillColor('#475569').fontSize(8.5).font('Helvetica').text(b.label, x + 8, boxTop + 8);
    doc.fillColor('#0038A8').fontSize(12).font('Helvetica-Bold').text(b.value, x + 8, boxTop + 24);
  });

  let y = 258;
  doc
    .fillColor('#0F172A')
    .fontSize(12)
    .font('Helvetica-Bold')
    .text('1. Reservations & Utilization by Campus Venue', 45, y);
  y += 20;

  doc.rect(45, y, 505, 20).fill('#0038A8');
  doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
  doc.text('Venue Name', 52, y + 6);
  doc.text('Capacity', 190, y + 6);
  doc.text('Total', 260, y + 6);
  doc.text('Approved', 315, y + 6);
  doc.text('Denied', 385, y + 6);
  doc.text('Pending', 440, y + 6);
  doc.text('Booked Hrs', 490, y + 6);
  y += 20;

  if (dataset.venueSummary.length === 0) {
    doc.rect(45, y, 505, 22).fill('#F8FAFC');
    doc
      .fillColor('#64748B')
      .fontSize(9)
      .font('Helvetica')
      .text('No venue bookings recorded for the selected filters.', 52, y + 6);
    y += 22;
  } else {
    dataset.venueSummary.forEach((v, i) => {
      const rowBg = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      doc.rect(45, y, 505, 19).fill(rowBg);
      doc.fillColor('#1E293B').fontSize(9).font('Helvetica');
      doc.text(v.venueName, 52, y + 5);
      doc.text(String(v.capacity), 190, y + 5);
      doc.text(String(v.totalBookings || 0), 260, y + 5);
      doc.text(String(v.approvedCount || 0), 315, y + 5);
      doc.text(String(v.deniedCount || 0), 385, y + 5);
      doc.text(String(v.pendingCount || 0), 440, y + 5);
      doc.text(`${v.approvedHours || 0} hrs`, 490, y + 5);
      y += 19;
    });
  }

  y += 22;
  doc
    .fillColor('#0F172A')
    .fontSize(12)
    .font('Helvetica-Bold')
    .text('2. Reservation Volume by Recognized Student Organization (RSO)', 45, y);
  y += 20;

  doc.rect(45, y, 505, 20).fill('#0038A8');
  doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
  doc.text('Organization Name', 52, y + 6);
  doc.text('Category', 300, y + 6);
  doc.text('Total', 375, y + 6);
  doc.text('Approved', 425, y + 6);
  doc.text('Denied', 495, y + 6);
  y += 20;

  if (dataset.rsoSummary.length === 0) {
    doc.rect(45, y, 505, 22).fill('#F8FAFC');
    doc
      .fillColor('#64748B')
      .fontSize(9)
      .font('Helvetica')
      .text('No RSO reservations recorded for the selected filters.', 52, y + 6);
    y += 22;
  } else {
    dataset.rsoSummary.slice(0, BUSINESS_RULES.REPORT_PDF_TOP_RSOS_LIMIT).forEach((r, i) => {
      if (y > 740) {
        doc.addPage();
        y = 50;
      }
      const rowBg = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      doc.rect(45, y, 505, 19).fill(rowBg);
      doc.fillColor('#1E293B').fontSize(8.5).font('Helvetica');
      doc.text(r.rsoName.slice(0, 48), 52, y + 5);
      doc.text(r.rsoType.toUpperCase(), 300, y + 5);
      doc.text(String(r.totalRequests), 375, y + 5);
      doc.text(String(r.approvedCount || 0), 425, y + 5);
      doc.text(String(r.deniedCount || 0), 495, y + 5);
      y += 19;
    });
  }

  doc
    .fontSize(8)
    .fillColor('#64748B')
    .text(
      'Official system-generated descriptive analytics document from A-VENUE V2 (Adamson University).',
      45,
      780,
      { align: 'center', width: 505 }
    );

  doc.end();
});

export default router;
