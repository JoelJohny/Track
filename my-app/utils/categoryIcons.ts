import {
    Bed,
    Bike,
    Briefcase,
    Bus,
    Camera,
    Car,
    Coffee,
    Dumbbell,
    Film,
    Fuel,
    Gift,
    Globe,
    Heart,
    Home,
    Landmark,
    Map,
    Music,
    Pill,
    Pizza,
    Plane,
    Receipt,
    Shirt,
    ShoppingBag,
    ShoppingCart,
    Smartphone,
    Star,
    Stethoscope,
    Tag,
    Ticket,
    Train,
    Utensils,
    Wallet,
} from 'lucide-react-native';

const CATEGORY_ICON_MAP = {
    Coffee,
    ShoppingBag,
    ShoppingCart,
    Bus,
    Plane,
    Train,
    Car,
    Bike,
    Fuel,
    Bed,
    Home,
    Map,
    Landmark,
    Heart,
    Briefcase,
    Wallet,
    Receipt,
    Music,
    Film,
    Gift,
    Star,
    Camera,
    Smartphone,
    Globe,
    Utensils,
    Pizza,
    Shirt,
    Dumbbell,
    Pill,
    Stethoscope,
    Ticket,
    Tag,
} as const;

type CategoryIconComponent = typeof Coffee;

export type CategoryIconName = keyof typeof CATEGORY_ICON_MAP;

const LEGACY_ICON_ALIASES: Record<string, CategoryIconName> = {
    home: 'Home',
    bag: 'ShoppingBag',
    coffee: 'Coffee',
    bus: 'Bus',
    plane: 'Plane',
    car: 'Car',
    heart: 'Heart',
    briefcase: 'Briefcase',
    music: 'Music',
    star: 'Star',
    gift: 'Gift',
    camera: 'Camera',
};

export const CATEGORY_ICON_OPTIONS: Array<{ id: CategoryIconName; icon: CategoryIconComponent }> =
    Object.entries(CATEGORY_ICON_MAP).map(([id, icon]) => ({
        id: id as CategoryIconName,
        icon,
    }));

export const getCategoryIconByName = (iconName?: string): CategoryIconComponent => {
    if (!iconName) {
        return CATEGORY_ICON_MAP.Coffee;
    }

    const normalized = iconName.trim();

    // Own-property checks only: `in` would also match "constructor" or "__proto__"
    // from an imported file and hand back a non-component that crashes rendering.
    if (Object.prototype.hasOwnProperty.call(CATEGORY_ICON_MAP, normalized)) {
        return CATEGORY_ICON_MAP[normalized as CategoryIconName];
    }

    const aliasKey = normalized.toLowerCase();
    const aliasedName = Object.prototype.hasOwnProperty.call(LEGACY_ICON_ALIASES, aliasKey)
        ? LEGACY_ICON_ALIASES[aliasKey]
        : undefined;

    if (aliasedName) {
        return CATEGORY_ICON_MAP[aliasedName];
    }

    return CATEGORY_ICON_MAP.Coffee;
};
