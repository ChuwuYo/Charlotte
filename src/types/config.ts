import type { AUTO_MODE, DARK_MODE, LIGHT_MODE } from "@constants/constants";

export type SiteConfig = {
	title: string;
	subtitle: string;
	url: string;

	lang: "en" | "zh_CN" | "zh_TW" | "ja";
	keywords: string; // SEO 关键词
	description: string; // 站点描述

	themeColor: {
		hue: number;
		fixed: boolean;
	};
	defaultTheme: LIGHT_DARK_MODE;
	banner: {
		enable: boolean;
		src: string;
		position?: "top" | "center" | "bottom";
		credit: {
			enable: boolean;
			text: string;
			url?: string;
		};
		text?: {
			title?: string;
			subtitle?: Array<{
				text: string;
				author?: string;
			}>;
			color?: {
				title?: { light: string; dark: string } | "default";
				subtitle?: { light: string; dark: string } | "default";
				author?: { light: string; dark: string } | "default";
			};
			quoteFloat?: boolean;
			blend?: "normal" | "plus-lighter"; // 副标题、角标与作者的混合模式，默认 "normal"（不影响主标题）
		};
	};
	toc: {
		enable: boolean;
		depth: 1 | 2 | 3;
	};
	layout?: {
		// Base unit of spacing, sizes, icons, radii and the generic type scale (Tailwind --spacing), rem, default 0.1875
		spacing?: number;
		// Font sizes of the named text roles, rem
		fontSize?: {
			meta?: number; // dates, categories, tags, counts; default 0.703125
			ui?: number; // sidebar items, excerpts, nav links; default 0.796875
			prose?: number; // article body; default 0.9375
			cardTitle?: number; // post card titles; default 1.5
			widgetTitle?: number; // sidebar widget titles; default 0.9375
		};
		sidebarWidth?: number; // rem, default 11.25
		// Page width = clamp(min, viewport% of the window, max)
		pageWidth?: {
			min?: number; // rem, default 48
			viewport?: number; // percent of the window width, default 70
			max?: number; // rem, default 63
		};
	};
	startDate: string;

	favicon: Favicon[];
	pinnedPost?: string | string[];

	performance?: {
		externalLinkWarmup?: {
			enable?: boolean;
			enableFetch?: boolean;
			urls?: string[];
		};
	};
};

export type Favicon = {
	src: string;
	theme?: "light" | "dark";
	sizes?: string;
};

export enum LinkPreset {
	Home = 0,
	Archive = 1,
	About = 2,
}

export type NavBarLink = {
	name: string;
	url: string;
	external?: boolean;
	children?: NavBarLink[]; // 支持下拉菜单子项
};

export type NavBarLogo =
	| {
			type: "icon";
			icon?: string; // Iconify 图标名，默认 "material-symbols:home-outline-rounded"
	  }
	| {
			type: "image";
			src?: string; // 图片路径：以 "/" 开头相对于 /public，外链为完整 URL，其余相对于 /src；留空时回退到 siteConfig.favicon[0]?.src
			border?: boolean; // 是否显示主题色边框，默认 true
	  };

export type NavBarConfig = {
	logo?: NavBarLogo; // 导航栏品牌图标：纯图标（icon）或圆形图片容器（image）；留空时沿用 favicon 回退逻辑
	links: (NavBarLink | LinkPreset)[];
	opacity?: number; // 导航栏透明度百分比，范围 0-100，默认 100（完全不透明）
	hideButtonsOnPostPage?: boolean; // 在文章页面是否隐藏主题切换等按钮，默认 false
};

export type ProfileConfig = {
	avatar?: string;
	name: string;
	bio?: string;
	links: {
		name: string;
		url: string;
		icon: string;
	}[];
};

export type LicenseConfig = {
	enable: boolean;
	name: string;
	url: string;
};

export type LIGHT_DARK_MODE =
	typeof LIGHT_MODE | typeof DARK_MODE | typeof AUTO_MODE;

export type ExpressiveCodeConfig = {
	theme: string;
};
