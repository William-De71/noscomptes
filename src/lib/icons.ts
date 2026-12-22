// Icônes proposées pour les catégories et les comptes. On importe une liste
// choisie plutôt que toute la bibliothèque, pour garder l'application légère.
import {
	Archive, Banknote, Briefcase, Building, Car, Coins, CreditCard, Droplet, Flame, Fuel, Gift,
	GraduationCap, HandCoins, HeartPulse, House, Landmark, Laptop, ListMusic, Newspaper, PawPrint,
	Percent, PiggyBank, Plane, Scissors, Shield, Shirt, ShoppingCart, Smartphone, Sofa, SprayCan,
	Stethoscope, Tag, Ticket, TrendingUp, Users, Utensils, Wallet, Wifi, Wrench, Zap,
	Target, Umbrella, Baby, Sun, Bike, Tent, Heart
} from '@lucide/svelte';
import type { Component } from 'svelte';

export const ICONS: Record<string, Component> = {
	tag: Tag, briefcase: Briefcase, 'heart-pulse': HeartPulse, coins: Coins, fuel: Fuel,
	wrench: Wrench, car: Car, 'shopping-cart': ShoppingCart, 'spray-can': SprayCan,
	stethoscope: Stethoscope, utensils: Utensils, ticket: Ticket, plane: Plane, gift: Gift,
	shirt: Shirt, 'graduation-cap': GraduationCap, sofa: Sofa, flame: Flame, laptop: Laptop,
	'paw-print': PawPrint, scissors: Scissors, banknote: Banknote, wifi: Wifi, shield: Shield,
	droplet: Droplet, house: House, zap: Zap, 'building-2': Building, building: Building,
	music: ListMusic, smartphone: Smartphone, newspaper: Newspaper, 'credit-card': CreditCard,
	percent: Percent, 'hand-coins': HandCoins, 'trending-up': TrendingUp, landmark: Landmark,
	wallet: Wallet, 'piggy-bank': PiggyBank, users: Users, archive: Archive,
	target: Target, umbrella: Umbrella, baby: Baby, sun: Sun, bike: Bike, tent: Tent, heart: Heart
};

/** Icônes proposées pour les objectifs d'épargne */
export const GOAL_ICONS = ['target', 'umbrella', 'plane', 'sun', 'tent', 'car', 'bike', 'house', 'sofa', 'laptop', 'gift', 'baby', 'graduation-cap', 'heart', 'paw-print', 'wrench'];

export const iconFor = (name: string): Component => ICONS[name] ?? Tag;
