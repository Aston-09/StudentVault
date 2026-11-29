-- Run once on databases created with the original database.sql.
BEGIN;

ALTER TABLE USES ADD COLUMN technology_name TEXT;
UPDATE USES AS u
SET technology_name = t.technology_name
FROM TECHNOLOGY AS t
WHERE u.technology_id = t.technology_id;
ALTER TABLE USES ALTER COLUMN technology_name SET NOT NULL;
ALTER TABLE USES DROP CONSTRAINT uses_pkey;
ALTER TABLE USES DROP COLUMN technology_id;
ALTER TABLE USES ADD PRIMARY KEY (project_id, technology_name);
-- Existing names are preserved; the length limit applies to new and updated rows.
ALTER TABLE USES ADD CONSTRAINT uses_technology_name_length
    CHECK (char_length(btrim(technology_name)) BETWEEN 1 AND 80) NOT VALID;

-- The old catalog remains for review, but users can no longer read or add to it.
DROP POLICY IF EXISTS "Everyone can view technologies" ON TECHNOLOGY;
DROP POLICY IF EXISTS "Authenticated users can add technologies" ON TECHNOLOGY;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'student-files', 'student-files', false, 10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'application/zip']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Student can upload to their own folder" ON storage.objects;
CREATE POLICY "Student can upload to their own folder" ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'student-files'
    AND auth.uid()::text = (string_to_array(name, '/'))[2]
    AND (
        (split_part(name, '/', 1) = 'certificates' AND lower(name) ~ '\.(pdf|jpe?g|png)$')
        OR (split_part(name, '/', 1) = 'projects' AND lower(name) ~ '\.(pdf|zip|jpe?g|png)$')
    )
);

COMMIT;
