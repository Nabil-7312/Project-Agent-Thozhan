import { CheckCircle2, Clock3, AlertCircle } from 'lucide-react';

export function VerificationStatusText({
  status,
}: {
  status: 'pending' | 'verified' | 'needs_review' | string;
}) {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (status === 'needs_review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Needs Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#415A51] whitespace-nowrap">
      <Clock3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Pending Review
    </span>
  );
}

export function ProcessingStageText({ stage }: { stage: string | null }) {
  const map: Record<string, string> = {
    completed: 'OCR & Classified',
    classified: 'Classified',
    ocr_completed: 'OCR Completed',
    fallback_stored: 'Stored Safely',
    uploaded: 'Uploaded',
  };
  const label = (stage && map[stage]) || 'Stored Safely';
  return <span className="text-xs text-[#627B72]">{label}</span>;
}
