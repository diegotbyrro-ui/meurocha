import type { Metadata } from 'next';
import TourCinematografico from './TourCinematografico';
import './tour.css';

export const metadata: Metadata = {
  title: 'Tour 3D | Easy Rota do Mar · Rocha Empreendimentos',
  description: 'Veja a orientação solar do Easy Rota do Mar e explore os andares e as plantas 3D das torres Norte e Sul.',
  robots: { index: false, follow: false },
};

export default function TourEasyRotaPage() {
  return <TourCinematografico />;
}
