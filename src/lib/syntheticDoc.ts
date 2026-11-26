/**
 * Generates safe synthetic citizen test documents in-browser so users and testers
 * never need to upload real Aadhaar, PAN, or bank documents during Phase 1 validation.
 */

export function createSyntheticIncomeCertificatePng(): Promise<File> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context unavailable'));
      return;
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 960, 640);

    ctx.strokeStyle = '#064E3B';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 912, 592);

    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(28, 28, 904, 96);

    ctx.fillStyle = '#064E3B';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('SYNTHETIC TEST DOCUMENT - INCOME CERTIFICATE', 52, 72);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#047857';
    ctx.fillText('For Agent Thozhan Phase 1 Testing Only (No Real Personal Data)', 52, 102);

    ctx.fillStyle = '#111827';
    ctx.font = '18px sans-serif';
    const lines = [
      'Certificate Reference: TN-SYNTH-INC-2026-00412',
      'Applicant Name: K. Aravindhan (Synthetic Citizen)',
      'District: Chennai, Tamil Nadu',
      'Annual Family Income: INR 1,80,000 (Sample Test Value)',
      'Issuing Authority: Synthetic Revenue Verification Desk',
      'Issue Date: 26 November 2026',
      'Note: Synthetic document generated solely for vault verification.',
    ];
    lines.forEach((line, idx) => {
      ctx.fillText(line, 56, 185 + idx * 46);
    });

    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to generate PNG blob'));
        return;
      }
      resolve(
        new File([blob], 'synthetic_income_certificate.png', {
          type: 'image/png',
        })
      );
    }, 'image/png');
  });
}

export function createSyntheticNativityCertificatePdf(): File {
  const textLines = [
    'SYNTHETIC TEST DOCUMENT - NATIVITY CERTIFICATE',
    'Certificate ID: TN-SYNTH-NAT-2026-00981',
    'Holder Name: M. Kavitha (Synthetic Citizen)',
    'Residence District: Madurai, Tamil Nadu',
    'Years of Residence: 15 Years (Synthetic Sample)',
    'Purpose: Agent Thozhan Phase 1 Vault Verification',
  ];

  const streamContent = [
    'BT',
    '/F1 14 Tf',
    '50 740 Td',
    '22 TL',
    ...textLines.map((line) => `(${line.replace(/[()\\]/g, '')}) Tj T*`),
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${streamContent.length} >> stream\n${streamContent}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new File([pdf], 'synthetic_nativity_certificate.pdf', {
    type: 'application/pdf',
  });
}
