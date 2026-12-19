# Business knowledge base

Knowledge documents and chunks are stored in PostgreSQL, keyed by `businessId`. API handlers get the business ID from the current authenticated organization membership; request bodies cannot choose it. The chunk relation also uses `(businessId, documentId)` as a composite foreign key. FAQ records remain the existing FAQ feature and are included in retrieval.

Owners and admins can add/edit/delete text sources, organize by category, enable or disable retrieval, preview stored content, and upload PDF, Markdown, and TXT. Documents are chunked around sentence boundaries with overlap. Text entries are limited to 100,000 characters. Markdown/TXT uploads are limited to 1 MiB; PDF files are limited to 5 MiB and extracted text to 100,000 characters.

PDF processing extracts embedded text only, rejects malformed or empty files, and does not execute document content. Scanned/image-only PDFs are unsupported because OCR is not implemented. Original upload bytes are not retained. `pdfjs-dist` is Apache-2.0; it is used in the Node route runtime.

Retrieval combines PostgreSQL `websearch_to_tsquery` ranking with lexical token overlap. It filters every query by the resolved business ID and only returns enabled, ready sources. FAQ and document rows are always scoped to that same business. pgvector is not installed/available in the local PostgreSQL environment, so no vector database or embedding request is required.
