-- 181: he answers by speaking on the iPad, so the answer box gets what dictation writes:
--   "Twenty three.", "it's 23", "three quarters", "two and a half", "nine point five", "minus four", "I think 40 cm"
-- spoken_number() turns number words into digits and drops the talk around the answer; normalize_answer() calls it
-- first, so the stored key and his answer go through the same steps. A different number is still never the same answer.
-- Safe to re-run.
create or replace function public.spoken_number(t text) returns text
language plpgsql immutable as $$
declare
  s text := lower(coalesce(t, ''));
  w text[]; o text[] := '{}'; i int := 1; n int;
  units constant text[] := array['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve',
    'thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  tens constant text[] := array['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  dens constant text[] := array['','half','third','quarter','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth'];
  tok text; total numeric; cur numeric; got boolean; v numeric; frac text; d int; k int;
begin
  -- the talk around an answer
  s := regexp_replace(s, '[?!]+', ' ', 'g');
  s := regexp_replace(s, '\.\s*$', '');
  s := regexp_replace(s, '\s(submit|send it|done)\s*$', '');
  s := regexp_replace(s, '^\s*((um+|uh+|er+|hmm+|so|okay|ok|well|like|maybe|is it|i think( it''?s| it is)?|it''?s|it is|the answer is|answer is|my answer is|answer)[\s,]+)+', '');
  s := regexp_replace(s, '\m(per cent|percent)\M', '%', 'g');
  s := regexp_replace(s, '\m(equals|equal to)\M', '=', 'g');
  s := regexp_replace(s, '([a-z])-([a-z])', '\1 \2', 'g');          -- "forty-five"
  s := regexp_replace(s, '(^|\s)-\s*', '\1minus ', 'g');
  if s !~ '\m(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|half|halves|quarters?|point|minus|negative|a third)\M' then
    return btrim(regexp_replace(s, '\s+', ' ', 'g'));
  end if;
  w := regexp_split_to_array(btrim(regexp_replace(s, '\s+', ' ', 'g')), ' ');
  n := coalesce(array_length(w, 1), 0);
  while i <= n loop
    tok := w[i];
    if tok in ('minus', 'negative') then o := array_append(o, ('-')::text); i := i + 1; continue; end if;
    -- a whole number in words (or digits) followed by more number words
    total := 0; cur := 0; got := false;
    while i <= n loop
      tok := w[i];
      if tok ~ '^\d+$' and not got then cur := tok::numeric; got := true;
      elsif array_position(units, tok) is not null then cur := cur + array_position(units, tok) - 1; got := true;
      elsif array_position(tens, tok) is not null and tok <> '' then cur := cur + (array_position(tens, tok) - 1) * 10; got := true;
      elsif tok = 'hundred' and got then cur := cur * 100;
      elsif tok = 'thousand' and got then total := total + cur * 1000; cur := 0;
      elsif tok = 'million' and got then total := total + cur * 1000000; cur := 0;
      elsif tok = 'and' and got and i < n and (array_position(units, w[i+1]) is not null or array_position(tens, w[i+1]) is not null) and cur >= 100 then null;
      else exit; end if;
      i := i + 1;
    end loop;
    if got then
      v := total + cur;
      -- "point five", "point two five"
      if i <= n and w[i] = 'point' then
        frac := ''; k := i + 1;
        while k <= n and (array_position(units, w[k]) between 1 and 10 or w[k] ~ '^\d+$') loop
          frac := frac || coalesce(nullif((array_position(units, w[k]) - 1)::text, ''), w[k]); k := k + 1;
        end loop;
        if frac <> '' then o := array_append(o, ((v::text || '.' || frac))::text); i := k; continue; end if;
      end if;
      -- "three quarters", "two fifths", "one half": the number is the top of a fraction
      if i <= n and array_position(dens, regexp_replace(regexp_replace(w[i], 'ves$', 'f'), 's$', '')) is not null then
        d := case when w[i] ~ '^hal' then 2 else array_position(dens, regexp_replace(w[i], 's$', '')) end;
        o := array_append(o, ((v::text || '/' || d::text))::text); i := i + 1; continue;
      end if;
      -- "two and a half", "two and three quarters"
      if i + 2 <= n and w[i] = 'and' and w[i+1] in ('a', 'one') and w[i+2] ~ '^(half|quarter|third)' then
        d := case when w[i+2] ~ '^half' then 2 when w[i+2] ~ '^quarter' then 4 else 3 end;
        o := array_append(o, ((v::text || ' 1/' || d::text))::text); i := i + 3; continue;
      end if;
      if i + 2 <= n and w[i] = 'and' and array_position(units, w[i+1]) is not null
         and array_position(dens, regexp_replace(w[i+2], 's$', '')) is not null then
        o := o || (v::text || ' ' || (array_position(units, w[i+1]) - 1)::text || '/' || array_position(dens, regexp_replace(w[i+2], 's$', ''))::text);
        i := i + 3; continue;
      end if;
      -- "three over four", "seven out of ten"
      if i + 1 <= n and w[i] in ('over', 'out') then
        k := i + 1; if w[k] = 'of' then k := k + 1; end if;
        if k <= n and (array_position(units, w[k]) is not null or array_position(tens, w[k]) is not null or w[k] ~ '^\d+$') then
          o := array_append(o, ((v::text || '/'))::text); i := k; continue;
        end if;
      end if;
      o := array_append(o, (v::text)::text); continue;
    end if;
    -- "a half", "a quarter", "a third" on their own
    if tok = 'a' and i < n and w[i+1] ~ '^(half|quarter|third)$' then
      o := array_append(o, (('1/' || case w[i+1] when 'half' then '2' when 'quarter' then '4' else '3' end))::text); i := i + 2; continue;
    end if;
    if tok = 'half' then o := array_append(o, ('1/2')::text); i := i + 1; continue; end if;
    o := array_append(o, (tok)::text); i := i + 1;
  end loop;
  s := array_to_string(o, ' ');
  s := regexp_replace(s, '(\d)/ (\d)', '\1/\2', 'g');
  s := regexp_replace(s, '- (\d)', '-\1', 'g');
  s := regexp_replace(s, '(\d) %', '\1%', 'g');
  return btrim(s);
end $$;

create or replace function public.normalize_answer(t text) returns text
language plpgsql immutable as $$
declare
  s text := lower(public.spoken_number(t));
  m text[];
  v numeric;
begin
  s := translate(s, '−–—×', '---*');
  s := regexp_replace(s, '^\s*[a-z]\s*=\s*', '');                 -- "x = 9" → "9"
  s := regexp_replace(s, '(\d),(\d{3})', '\1\2', 'g');            -- 1,250 → 1250
  s := btrim(s);
  -- one number (whole, decimal, fraction or mixed), maybe with a $ in front and a unit or word after it
  m := regexp_match(s, '^\$?\s*(-?\d+(?:\.\d+)?)(?:\s+(\d+)\s*/\s*(\d+)|\s*/\s*(\d+))?\s*[a-z°%$/^23²³\s.]*$');
  if m is not null and s !~ '\m(am|pm|a\.m\.|p\.m\.)\M' then
    if m[2] is not null then v := m[1]::numeric + m[2]::numeric / nullif(m[3]::numeric, 0);
    elsif m[4] is not null then v := m[1]::numeric / nullif(m[4]::numeric, 0);
    else v := m[1]::numeric; end if;
    if v is not null then return 'n:' || trim(trailing '.' from trim(trailing '0' from round(v, 9)::text)); end if;
  end if;
  -- an expression with a unit after it: "(8x + 12) cm" is the same as "8x + 12"
  s := regexp_replace(s, '([0-9)])\s*(cm|mm|km|m|kg|g|ml|l|units?)(\^?[23²³])?\s*$', '\1');
  return regexp_replace(regexp_replace(s, '(row|column|col|and|answer|is)', '', 'g'),
                        '[^0-9a-z/.]', '', 'g');
end $$;
