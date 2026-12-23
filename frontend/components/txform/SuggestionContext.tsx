'use client';
import {Suggestion} from '@/lib/grpc/gen/prosper/v1/ledger';
import {createContext, useContext} from 'react';

// The suggestion is the open banking suggestion the form was seeded from, kept
// around so actions can prefill fields the form hid initially. Null when the user
// creates a transaction without picking a suggestion.
const SuggestionContext = createContext<Suggestion | null>(null);

export function SuggestionContextProvider(props: {
  suggestion: Suggestion | null;
  children: React.ReactNode;
}) {
  return (
    <SuggestionContext.Provider value={props.suggestion}>
      {props.children}
    </SuggestionContext.Provider>
  );
}

export function useSuggestion(): Suggestion | null {
  return useContext(SuggestionContext);
}
