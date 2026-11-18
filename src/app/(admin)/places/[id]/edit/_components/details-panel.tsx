"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import Field from "@/components/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PLACE_TYPES, placeTypeLabel, useUpdatePlace, type Place, type PlaceUpdate } from "@/hooks/use-places";
import { cleanList, EditCard, KeyValueInput, ListInput, sameList } from "./form-bits";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Saves only the fields in `changes`; toasts the result. */
function useSave(place: Place) {
  const update = useUpdatePlace();
  const save = (changes: PlaceUpdate, done = "Saved") => {
    if (Object.keys(changes).length === 0) return;
    update.mutate(
      { id: place.id, changes },
      { onSuccess: () => toast.success(done), onError: (err) => toast.error(err.message) },
    );
  };
  return { save, saving: update.isPending };
}

function ListingCard({ place }: { place: Place }) {
  const { save, saving } = useSave(place);
  const [name, setName] = useState(place.name);
  const [placeType, setPlaceType] = useState(place.placeType);
  const [description, setDescription] = useState(place.description);
  const [website, setWebsite] = useState(place.website ?? "");
  const [metadata, setMetadata] = useState(Object.entries(place.metadata).map(([key, value]) => ({ key, value })));

  const cleanMeta = Object.fromEntries(metadata.filter((r) => r.key.trim()).map((r) => [r.key.trim(), r.value.trim()]));
  const metaChanged = JSON.stringify(cleanMeta) !== JSON.stringify(place.metadata);

  const changes: PlaceUpdate = {
    ...(name.trim() !== place.name && { name: name.trim() }),
    ...(placeType !== place.placeType && { placeType }),
    ...(description.trim() !== place.description && { description: description.trim() }),
    ...(website.trim() !== (place.website ?? "") && { website: website.trim() }),
    ...(metaChanged && { metadata: cleanMeta }),
  };

  const onSave = () => {
    if (name.trim().length < 2) return toast.error("The name needs at least 2 characters.");
    if (website.trim() && !/^https?:\/\//i.test(website.trim())) return toast.error("Start the website with https://");
    save(changes, "Listing saved");
  };

  return (
    <EditCard title="Listing" description="What customers see first." onSave={onSave} saving={saving} dirty={Object.keys(changes).length > 0}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="place-name">
          <Input id="place-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={255} />
        </Field>
        <Field label="Type">
          <Select value={placeType} onValueChange={setPlaceType}>
            <SelectTrigger aria-label="Place type">
              <SelectValue placeholder="Choose a type" />
            </SelectTrigger>
            <SelectContent>
              {PLACE_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {placeTypeLabel(type)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field label="Description" htmlFor="place-description">
        <Textarea id="place-description" rows={6} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field label="Website" htmlFor="place-website" hint="Optional.">
        <Input id="place-website" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
      </Field>
      <Field label="Extra details (metadata)" hint="Free-form fields the listing carries, such as amenities. Saved as written.">
        <KeyValueInput rows={metadata} onChange={setMetadata} />
      </Field>
    </EditCard>
  );
}

function LocationCard({ place }: { place: Place }) {
  const { save, saving } = useSave(place);
  const [address, setAddress] = useState(place.address);
  const [landmarks, setLandmarks] = useState(place.landmarks ?? "");
  const [city, setCity] = useState(place.city);
  const [state, setState] = useState(place.state);
  const [country, setCountry] = useState(place.country);
  const [latitude, setLatitude] = useState(place.latitude ?? "");
  const [longitude, setLongitude] = useState(place.longitude ?? "");

  const lat = Number(latitude);
  const lng = Number(longitude);
  const coordsChanged = latitude.trim() !== (place.latitude ?? "") || longitude.trim() !== (place.longitude ?? "");

  const changes: PlaceUpdate = {
    ...(address.trim() !== place.address && { address: address.trim() }),
    ...(landmarks.trim() !== (place.landmarks ?? "") && { landmarks: landmarks.trim() }),
    ...(city.trim() !== place.city && { city: city.trim() }),
    ...(state.trim() !== place.state && { state: state.trim() }),
    ...(country.trim() !== place.country && { country: country.trim() }),
    ...(coordsChanged && { latitude: lat, longitude: lng }),
  };

  const onSave = () => {
    if (!address.trim() || !city.trim() || !state.trim() || !country.trim()) return toast.error("Address, city, state and country are required.");
    if (coordsChanged && (!latitude.trim() || !longitude.trim() || Number.isNaN(lat) || Number.isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)) {
      return toast.error("Enter a latitude between -90 and 90 and a longitude between -180 and 180.");
    }
    save(changes, "Location saved");
  };

  const mapUrl = !Number.isNaN(lat) && !Number.isNaN(lng) && latitude && longitude ? `https://www.google.com/maps?q=${lat},${lng}` : null;

  return (
    <EditCard title="Location" description="Where the place is. Coordinates power the map and 'near me'." onSave={onSave} saving={saving} dirty={Object.keys(changes).length > 0}>
      <Field label="Address" htmlFor="place-address">
        <Input id="place-address" value={address} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <Field label="Landmarks" htmlFor="place-landmarks" hint="Optional, e.g. Opposite Yaba Bus Stop.">
        <Input id="place-landmarks" value={landmarks} onChange={(e) => setLandmarks(e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="City" htmlFor="place-city">
          <Input id="place-city" value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
        <Field label="State" htmlFor="place-state">
          <Input id="place-state" value={state} onChange={(e) => setState(e.target.value)} />
        </Field>
        <Field label="Country" htmlFor="place-country">
          <Input id="place-country" value={country} onChange={(e) => setCountry(e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Latitude" htmlFor="place-lat">
          <Input id="place-lat" inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="6.5095" />
        </Field>
        <Field label="Longitude" htmlFor="place-lng">
          <Input id="place-lng" inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="3.3711" />
        </Field>
      </div>
      {mapUrl && (
        <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex text-xs font-semibold text-primary hover:underline">
          Check these coordinates on Google Maps
        </a>
      )}
    </EditCard>
  );
}

function ContactCard({ place }: { place: Place }) {
  const { save, saving } = useSave(place);
  const [emails, setEmails] = useState(place.emails);
  const [phones, setPhones] = useState(place.phoneNumbers);

  const nextEmails = cleanList(emails);
  const nextPhones = cleanList(phones);
  const changes: PlaceUpdate = {
    ...(!sameList(nextEmails, place.emails) && { emails: nextEmails }),
    ...(!sameList(nextPhones, place.phoneNumbers) && { phoneNumbers: nextPhones }),
  };

  const onSave = () => {
    const bad = nextEmails.find((e) => !EMAIL.test(e));
    if (bad) return toast.error(`"${bad}" isn't a valid email.`);
    const short = nextPhones.find((p) => p.replace(/\D/g, "").length < 10);
    if (short) return toast.error(`"${short}" looks too short for a phone number.`);
    save(changes, "Contact details saved");
  };

  return (
    <EditCard title="Contact" description="How customers reach the place." onSave={onSave} saving={saving} dirty={Object.keys(changes).length > 0}>
      <Field label="Emails">
        <ListInput label="Email" type="email" values={emails} onChange={setEmails} placeholder="hello@example.com" addLabel="Add email" />
      </Field>
      <Field label="Phone numbers">
        <ListInput label="Phone" type="tel" values={phones} onChange={setPhones} placeholder="+2348012345678" addLabel="Add phone number" />
      </Field>
    </EditCard>
  );
}

/**
 * Listing, location and contact, each saved separately. Each card compares its fields with the
 * latest record, so saving one card never discards unsaved edits in another.
 */
export default function DetailsPanel({ place }: { place: Place }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <ListingCard place={place} />
      </div>
      <div className="space-y-4">
        <LocationCard place={place} />
        <ContactCard place={place} />
      </div>
    </div>
  );
}
