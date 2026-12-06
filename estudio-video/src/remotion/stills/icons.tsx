import {
  CalendarCheck,
  ClipboardList,
  Clock,
  HardHat,
  HeartPulse,
  Hospital,
  MapPin,
  Microscope,
  Waves,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { ToothIcon } from './ToothIcon';

// Íconos lucide (licencia ISC) + diente propio.
export const ICONS = {
  servicios: Hospital,
  'medicina-general': Stethoscope,
  especialistas: UserRound,
  laboratorio: Microscope,
  ultrasonidos: Waves,
  odontologia: ToothIcon,
  ocupacional: HardHat,
  horario: Clock,
  ubicacion: MapPin,
  citas: CalendarCheck,
  'temas-salud': HeartPulse,
  lista: ClipboardList,
} as const;

export type IconName = keyof typeof ICONS;
