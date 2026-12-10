export type PassengerType = "NORMAL" | "FEMALE" | "MALE";

export interface Passenger { ID: string; TargetID: string; PassengerType: PassengerType; NationalID: string; BirthDate: string; IsForeign: boolean; FirstName?: string; LastName?: string }

export interface PassengerPayload { national_id: string; birth_date: string; is_foreign: boolean; first_name: string; last_name: string }

/** A passenger remembered in the user's address book (reused when creating targets). */
export interface SavedPassenger { ID: string; NationalID: string; BirthDate: string; IsForeign: boolean; FirstName?: string; LastName?: string; LastUsedAt: string }
