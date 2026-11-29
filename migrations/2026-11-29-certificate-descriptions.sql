-- Adds descriptions without changing existing certificates or ownership policies.
ALTER TABLE public.certificate
ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''
CHECK (char_length(description) <= 4000);
