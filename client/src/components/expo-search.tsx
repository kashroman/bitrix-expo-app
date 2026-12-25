import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { expoSearchMonth, searchExposByTitle, type ExpoItem } from "@/lib/expo-data";
import { formatDate, formatDateRange, parseDate } from "@/lib/format";

function searchDateLabel(expo: ExpoItem): string {
  const start = parseDate(expo.expoStart);
  const end = parseDate(expo.expoEnd);
  if (start && end) return formatDateRange(expo.expoStart, expo.expoEnd);
  if (start) return `${formatDate(expo.expoStart)} · окончание не указано`;
  if (end) return `${formatDate(expo.expoEnd)} · начало не указано`;
  return "Дата проведения не указана в Битриксе";
}

export function ExpoSearch({
  value,
  onChange,
  onSelect,
  enabled,
}: {
  value: string;
  onChange: (value: string) => void;
  onSelect: (expo: ExpoItem) => void;
  enabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = useId();
  const text = value.trim();

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(text), text.length < 2 ? 0 : 300);
    return () => window.clearTimeout(timer);
  }, [text]);

  useEffect(() => setActiveIndex(-1), [text, open]);

  const results = useQuery({
    queryKey: ["expo-title-search", debounced],
    queryFn: () => searchExposByTitle(debounced),
    enabled: enabled && open && debounced.length >= 2,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const current = debounced === text && text.length >= 2;
  const items = current ? results.data?.items ?? [] : [];
  const selectable = items.map((expo, index) => ({ expo, index })).filter(({ expo }) => expoSearchMonth(expo));

  const choose = (expo: ExpoItem) => {
    if (!expoSearchMonth(expo)) return;
    setOpen(false);
    setActiveIndex(-1);
    onChange("");
    onSelect(expo);
  };

  return (
    <div
      className="relative w-full sm:w-64"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        value={value}
        onChange={(event) => { onChange(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
          } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && selectable.length) {
            event.preventDefault();
            const currentIndex = selectable.findIndex(({ index }) => index === activeIndex);
            const offset = event.key === "ArrowDown" ? 1 : -1;
            const nextIndex = currentIndex < 0
              ? (offset > 0 ? 0 : selectable.length - 1)
              : (currentIndex + offset + selectable.length) % selectable.length;
            setActiveIndex(selectable[nextIndex].index);
          } else if (event.key === "Enter" && open && selectable.length) {
            event.preventDefault();
            choose(items[activeIndex] && expoSearchMonth(items[activeIndex]) ? items[activeIndex] : selectable[0].expo);
          }
        }}
        placeholder="Найти выставку"
        aria-label="Найти выставку"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && items[activeIndex] ? `${listId}-${items[activeIndex].id}` : undefined}
        className="h-9 pl-8"
        data-testid="filter-expo-search"
      />
      {open ? (
        <div className="absolute left-0 top-full z-50 mt-1 w-full min-w-[300px] overflow-hidden rounded-md border bg-popover shadow-lg sm:w-[380px]" id={listId} role="listbox" aria-label="Найденные выставки">
          {!enabled ? (
            <p className="p-3 text-xs text-muted-foreground">Поиск доступен внутри Битрикса.</p>
          ) : text.length < 2 ? (
            <p className="p-3 text-xs text-muted-foreground">Введите не менее двух символов названия.</p>
          ) : !current || results.isFetching ? (
            <p className="flex items-center gap-2 p-3 text-xs text-muted-foreground" role="status"><Loader2 className="h-3 w-3 animate-spin" /> Ищем выставки…</p>
          ) : results.isError ? (
            <p className="p-3 text-xs text-red-700" role="status">Не удалось найти выставки. Проверьте соединение и попробуйте ещё раз.</p>
          ) : items.length === 0 ? (
            <p className="p-3 text-xs text-muted-foreground" role="status">Выставки не найдены.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto p-1">
              {items.map((expo, index) => {
                const hasDate = Boolean(expoSearchMonth(expo));
                return (
                  <button
                    type="button"
                    role="option"
                    id={`${listId}-${expo.id}`}
                    key={expo.id}
                    aria-selected={index === activeIndex}
                    disabled={!hasDate}
                    onPointerDown={(event) => event.preventDefault()}
                    onMouseEnter={() => hasDate && setActiveIndex(index)}
                    onClick={() => choose(expo)}
                    className={`block w-full rounded px-3 py-2 text-left text-sm ${index === activeIndex ? "bg-accent" : "hover:bg-accent"} disabled:cursor-not-allowed disabled:opacity-60`}
                    data-testid={`expo-search-result-${expo.id}`}
                  >
                    <span className="block font-medium">{expo.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {searchDateLabel(expo)}
                    </span>
                  </button>
                );
              })}
              {results.data?.truncated ? <p className="px-3 py-2 text-xs text-muted-foreground">Показаны первые результаты. Уточните название, чтобы найти остальные.</p> : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
