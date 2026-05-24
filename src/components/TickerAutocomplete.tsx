"use client";

import {
  KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { formInputClass } from "@/components/formStyles";
import type { TickerSuggestion } from "@/types/search";

interface TickerAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function TickerAutocomplete({
  value,
  onChange,
  disabled = false,
  placeholder = "e.g. 823 or AAPL",
}: TickerAutocompleteProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [suggestions, setSuggestions] = useState<TickerSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  const fetchSuggestions = useCallback(async (query: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(query)}`,
        { signal: controller.signal },
      );
      if (!res.ok) {
        setSuggestions([]);
        return;
      }
      const data = (await res.json()) as { suggestions: TickerSuggestion[] };
      setSuggestions(data.suggestions ?? []);
      setHighlightIndex(-1);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setSuggestions([]);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (value.trim().length < 1) {
      setSuggestions([]);
      setIsOpen(false);
      setIsLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      setIsOpen(true);
      fetchSuggestions(value.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [value, fetchSuggestions]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function selectSuggestion(suggestion: TickerSuggestion) {
    onChange(suggestion.symbol);
    setIsOpen(false);
    setSuggestions([]);
    setHighlightIndex(-1);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === "Escape") setIsOpen(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) =>
        i <= 0 ? suggestions.length - 1 : i - 1,
      );
    } else if (e.key === "Enter" && highlightIndex >= 0) {
      e.preventDefault();
      selectSuggestion(suggestions[highlightIndex]);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  }

  const showDropdown = isOpen && value.trim().length >= 1;

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => value.trim().length >= 1 && setIsOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listboxId}
        aria-autocomplete="list"
        className={`w-full ${formInputClass}`}
      />
      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-zinc-200 bg-white py-1 shadow-lg"
        >
          {isLoading && suggestions.length === 0 && (
            <li className="px-3 py-2 text-sm text-zinc-500">Searching…</li>
          )}
          {!isLoading && suggestions.length === 0 && (
            <li className="px-3 py-2 text-sm text-zinc-500">No matches</li>
          )}
          {suggestions.map((s, index) => (
            <li
              key={s.symbol}
              role="option"
              aria-selected={index === highlightIndex}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => selectSuggestion(s)}
              onMouseEnter={() => setHighlightIndex(index)}
              className={`cursor-pointer px-3 py-2 text-sm ${
                index === highlightIndex
                  ? "bg-zinc-100 text-zinc-900"
                  : "text-zinc-900 hover:bg-zinc-50"
              }`}
            >
              <span className="font-mono font-medium">{s.symbol}</span>
              {s.shortName && (
                <span className="ml-2 text-zinc-500">{s.shortName}</span>
              )}
              {s.exchange && (
                <span className="ml-1 text-xs text-zinc-400">
                  ({s.exchange})
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
