import type { Passenger, PassengerPayload, SavedPassenger } from "@/features/passengers/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export const savedPassengers = {
  list: () => unwrap(http.get<SavedPassenger[]>(`${P}/saved-passengers`)),
  create: (b: PassengerPayload) => unwrap(http.post<SavedPassenger[]>(`${P}/saved-passengers`, b)),
  update: (id: string, b: PassengerPayload) => unwrap(http.put<SavedPassenger>(`${P}/saved-passengers/${id}`, b)),
  remove: (id: string) => unwrap(http.delete(`${P}/saved-passengers/${id}`)),
};

const base = (id: string) => `${P}/targets/${id}/passengers`;
export const passengers = {
  list: (id: string) => unwrap(http.get<Passenger[]>(base(id))),
  get: (id: string, pid: string) => unwrap(http.get<Passenger>(`${base(id)}/${pid}`)),
  create: (id: string, b: PassengerPayload) => unwrap(http.post<Passenger>(base(id), b)),
  update: (id: string, pid: string, b: PassengerPayload) => unwrap(http.put<Passenger>(`${base(id)}/${pid}`, b)),
  remove: (id: string, pid: string) => unwrap(http.delete(`${base(id)}/${pid}`)),
};
