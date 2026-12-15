"""
python manage.py process_documents [--failed] [--all] [--id <document id>]

Runs the OCR pipeline in the foreground. By default it picks up documents left waiting
("uploaded") or interrupted ("processing") when the server stopped.
    --failed  also retry documents that failed
    --all     read every document again (e.g. after improving the OCR)
    --id      one document only
"""
from django.core.management.base import BaseCommand

from apps.records.models import MedicalDocument, ProcessingStatus
from apps.records.processing import process_document


class Command(BaseCommand):
    help = "Run OCR on documents that are waiting, were interrupted, or (with flags) failed or done."

    def add_arguments(self, parser):
        parser.add_argument("--failed", action="store_true", help="Also retry failed documents.")
        parser.add_argument("--all", action="store_true", help="Read every document again.")
        parser.add_argument("--id", help="Process one document by id.")

    def handle(self, *args, **opts):
        qs = MedicalDocument.objects.all()
        if opts["id"]:
            qs = qs.filter(pk=opts["id"])
        elif not opts["all"]:
            statuses = [ProcessingStatus.UPLOADED, ProcessingStatus.PROCESSING]
            if opts["failed"]:
                statuses.append(ProcessingStatus.FAILED)
            qs = qs.filter(processing_status__in=statuses)

        ids = list(qs.order_by("created_at").values_list("pk", flat=True))
        if not ids:
            self.stdout.write("Nothing to process.")
            return
        # Put them back in the queue state, then run each one here (not in background threads).
        MedicalDocument.objects.filter(pk__in=ids).update(processing_status=ProcessingStatus.UPLOADED, error_message="")
        counts = {}
        for i, pk in enumerate(ids, start=1):
            process_document(pk)
            doc = MedicalDocument.objects.get(pk=pk)
            counts[doc.processing_status] = counts.get(doc.processing_status, 0) + 1
            note = f": {doc.error_message}" if doc.error_message else f" ({len(doc.ocr_text)} characters)"
            self.stdout.write(f"[{i}/{len(ids)}] {doc.file_name} -> {doc.processing_status}{note}")
        self.stdout.write(self.style.SUCCESS(", ".join(f"{n} {s}" for s, n in counts.items())))
