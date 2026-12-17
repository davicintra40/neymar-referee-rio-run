CREATE TABLE public.scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname text NOT NULL CHECK (char_length(nickname) BETWEEN 2 AND 14),
  score integer NOT NULL CHECK (score BETWEEN 1 AND 2000000),
  player text NOT NULL DEFAULT 'neymar' CHECK (char_length(player) <= 20),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scores_score_idx ON public.scores (score DESC, created_at);
GRANT SELECT, INSERT ON public.scores TO anon, authenticated;
GRANT ALL ON public.scores TO service_role;
ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read scores" ON public.scores FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add a valid score" ON public.scores FOR INSERT TO anon, authenticated
  WITH CHECK (char_length(nickname) BETWEEN 2 AND 14 AND score BETWEEN 1 AND 2000000);