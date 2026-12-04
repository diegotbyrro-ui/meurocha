import type { Metadata } from 'next';
import TourCinematografico from './TourCinematografico';
import './tour.css';

export const metadata: Metadata = {
  title: 'Tour 3D | Easy Rota do Mar · Rocha Empreendimentos',
  description: 'Explore a Torre Norte, conheça o pavimento tipo e visite o apartamento decorado do Easy Rota do Mar.',
  robots: { index: false, follow: false },
};

export default function TourEasyRotaPage() {
  return <TourCinematografico />;
}
