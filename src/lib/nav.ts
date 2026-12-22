import {
	ArrowLeftRight, Bell, CalendarCheck, ChartColumn, ChartPie, Goal, LayoutDashboard, PiggyBank, Settings, Upload
} from '@lucide/svelte';

export const NAV = [
	{ href: '/', label: 'Accueil', icon: LayoutDashboard },
	{ href: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
	{ href: '/budget', label: 'Budget', icon: ChartPie },
	{ href: '/echeances', label: 'Échéances', icon: CalendarCheck },
	{ href: '/epargne', label: 'Épargne', icon: PiggyBank },
	{ href: '/objectifs', label: 'Objectifs', icon: Goal },
	{ href: '/alertes', label: 'Alertes', icon: Bell },
	{ href: '/bilan', label: 'Bilan annuel', icon: ChartColumn },
	{ href: '/import', label: 'Import', icon: Upload },
	{ href: '/reglages', label: 'Réglages', icon: Settings }
];

/** Les quatre entrées de la barre du bas sur mobile ; le reste est dans « Plus ». */
export const MOBILE_MAIN = ['/', '/transactions', '/budget', '/echeances'];

export const isActive = (pathname: string, href: string) =>
	href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
