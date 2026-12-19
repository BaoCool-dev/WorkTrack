-- Khóa ngoại chưa có index nào bắt đầu bằng (các) cột của nó. Chỉ ĐỌC catalog, không ghi gì.
SELECT c.conrelid::regclass AS bang,
       string_agg(a.attname, ', ' ORDER BY x.n) AS cot,
       c.confrelid::regclass AS tham_chieu
FROM pg_constraint c
CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS x(attnum, n)
JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = x.attnum
WHERE c.contype = 'f'
  AND c.connamespace = 'public'::regnamespace
  AND NOT EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indrelid = c.conrelid
      AND (i.indkey::int2[])[0:array_length(c.conkey,1)-1] @> c.conkey
  )
GROUP BY c.conrelid, c.confrelid, c.conname
ORDER BY 1, 2;
