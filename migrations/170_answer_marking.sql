-- 170: marking compares numbers, not spelling. "60" was marked wrong because the key says "60 km/h". Every answer
-- that is one number with a unit or a word after it ("60 km/h", "27 pens", "40°", "$34", "3/4", "2 1/3", "x = 9",
-- "1,250") is reduced to its value before comparing, so 60 = 60 km/h, 0.75 = 3/4, 9 = x = 9. Anything else
-- (expressions, lists, words) is compared exactly as before. A different number is never the same answer.
-- Safe to re-run.
create or replace function public.normalize_answer(t text) returns text
language plpgsql immutable as $$
declare
  s text := lower(coalesce(t, ''));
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
  s := regexp_replace(lower(coalesce(t, '')), '([0-9)])\s*(cm|mm|km|m|kg|g|ml|l|units?)(\^?[23²³])?\s*$', '\1');
  return regexp_replace(regexp_replace(s, '(row|column|col|and|answer|is)', '', 'g'),
                        '[^0-9a-z/.]', '', 'g');
end $$;
