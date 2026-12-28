"use client";

import { NavigationLink } from "@/components/layout/NavigationLink";
import { IconButton } from "@/components/ui/IconButton";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import Image from "next/image";
import { Icon, type IconName } from "@/components/ui/Icon";
import { SessionTransitionTimeoutError } from "@/lib/api";

const items: ReadonlyArray<readonly [string, string, IconName]> = [
  ["Início", "/app", "home"],
  ["Formações", "/app/formacoes", "library"],
  ["Plano bíblico", "/app/plano-biblico", "book"],
  ["Cronograma", "/app/cronograma", "calendar"],
  ["Favoritos", "/app/favoritos", "heart"],
  ["Perfil", "/app/perfil", "user"]
];
const mobileItems = [items[0], items[1], items[2], items[4], items[5]];

function initials(name?: string) {
  return (name?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("") || "P").toLocaleUpperCase("pt-BR");
}

const RAIL_STORAGE_KEY = "servico-palavra-rail";
const RAIL_CHANGE_EVENT = "servico-palavra-rail-change";

function hasAdminRole(roles?: string[]) {
  return roles?.some((role) => ["admin", "administrador"].includes(role.trim().toLowerCase())) ?? false;
}

function isActivePath(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app" || pathname === "/app/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function subscribeRailPreference(onStoreChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === RAIL_STORAGE_KEY) {
      onStoreChange();
    }
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(RAIL_CHANGE_EVENT, onStoreChange);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(RAIL_CHANGE_EVENT, onStoreChange);
  };
}

function getRailPreferenceSnapshot() {
  try {
    return window.localStorage.getItem(RAIL_STORAGE_KEY) === "collapsed";
  } catch {
    return false;
  }
}

const THEME_CHANGE_EVENT = "servico-palavra-theme-change";

function subscribeTheme(onChange: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getDarkThemeSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function getServerThemeSnapshot() {
  return false;
}

function getServerRailPreferenceSnapshot() {
  return false;
}

export function AppShell({ children, admin = false }: { children: React.ReactNode; admin?: boolean }) {
  const pathname = usePathname();
  const { signOut, usuario } = useAuth();
  const showAdminLink = admin || hasAdminRole(usuario?.roles);
  const [menuOpen, setMenuOpen] = useState(false);
  const darkTheme = useSyncExternalStore(subscribeTheme, getDarkThemeSnapshot, getServerThemeSnapshot);
  const railCollapsed = useSyncExternalStore(subscribeRailPreference, getRailPreferenceSnapshot, getServerRailPreferenceSnapshot);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [isMobileNav, setIsMobileNav] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useFocusTrap({
    active: isMobileNav && menuOpen,
    containerRef: drawerRef,
    onEscape: closeMenu,
    initialFocusSelector: ".app-rail-nav a"
  });

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const updateMode = () => {
      setIsMobileNav(media.matches);
      if (!media.matches) {
        setMenuOpen(false);
      }
    };

    updateMode();
    media.addEventListener("change", updateMode);
    return () => media.removeEventListener("change", updateMode);
  }, []);

  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;

    const shouldHideDrawer = isMobileNav && !menuOpen;
    drawer.inert = shouldHideDrawer;
    if (shouldHideDrawer) {
      drawer.setAttribute("aria-hidden", "true");
    } else {
      drawer.removeAttribute("aria-hidden");
    }

    return () => {
      drawer.inert = false;
      drawer.removeAttribute("aria-hidden");
    };
  }, [isMobileNav, menuOpen]);

  useEffect(() => {
    if (!isMobileNav || !menuOpen) return;

    const main = mainRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousAriaHidden = main?.getAttribute("aria-hidden") ?? null;
    const previousInert = main?.inert ?? false;

    document.body.style.overflow = "hidden";
    if (main) {
      main.inert = true;
      main.setAttribute("aria-hidden", "true");
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      if (main) {
        main.inert = previousInert;
        if (previousAriaHidden === null) {
          main.removeAttribute("aria-hidden");
        } else {
          main.setAttribute("aria-hidden", previousAriaHidden);
        }
      }
    };
  }, [isMobileNav, menuOpen]);

  function toggleTheme() {
    const nextDark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", nextDark);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    try { window.localStorage.setItem("servico-palavra-theme", nextDark ? "dark" : "light"); } catch {}
  }

  async function sair() {
    if (signingOut) return;

    setSigningOut(true);
    setLogoutError(null);

    try {
      await signOut();
    } catch (error) {
      setLogoutError(error instanceof SessionTransitionTimeoutError
        ? error.message
        : "Não foi possível encerrar sua sessão. Tente novamente.");
    } finally {
      setSigningOut(false);
    }
  }

  function toggleRail() {
    const next = !railCollapsed;
    try { window.localStorage.setItem(RAIL_STORAGE_KEY, next ? "collapsed" : "expanded"); } catch {}
    window.dispatchEvent(new Event(RAIL_CHANGE_EVENT));
  }

  const activeLabel = admin || pathname.includes("/admin") ? "Admin" :
    items.find(([, href]) => isActivePath(pathname, href))?.[0] ?? "Serviço da Palavra";

  const navigation = (
    <>
      <nav className="app-rail-nav" aria-label={admin ? "Navegação administrativa" : "Navegação principal"}>
        {items.map(([label, href, icon]) => {
          const active = !admin && isActivePath(pathname, href);
          const displayLabel = label;
          return (
            <NavigationLink key={href} href={href} aria-label={displayLabel} aria-current={active ? "page" : undefined} className={active ? "active" : ""} onClick={closeMenu}>
              <Icon name={icon} /><b>{displayLabel}</b>
            </NavigationLink>
          );
        })}
        {showAdminLink && (
          <NavigationLink href="/app/admin/conteudos" aria-label="Admin" aria-current={pathname.includes("/admin") ? "page" : undefined} className={admin || pathname.includes("/admin") ? "active" : ""} onClick={closeMenu}>
            <Icon name="admin" /><b>Admin</b>
          </NavigationLink>
        )}
      </nav>
      <div className="app-rail-actions">
        {logoutError && <p role="alert">{logoutError}</p>}
        <button type="button" onClick={toggleTheme} aria-label={darkTheme ? "Modo claro" : "Modo escuro"}>
          <Icon name={darkTheme ? "sun" : "moon"} /><span>{darkTheme ? "Modo claro" : "Modo escuro"}</span>
        </button>
        <button type="button" onClick={sair} disabled={signingOut} aria-busy={signingOut}>
          {signingOut ? <i className="action-orbit rail-spinner" aria-hidden="true" /> : <Icon name="logout" />}
          <span>{signingOut ? "Saindo..." : "Sair"}</span>
        </button>
      </div>
    </>
  );

  return (
    <div className={`app-experience ${railCollapsed ? "rail-collapsed" : ""}`}>
      <a className="sp-skip-link" href="#main-content">Ir para o conteúdo</a>
      <header className="sp-topbar">
        <div className="sp-topbar-desktop">
          <IconButton className="sp-rail-toggle" onClick={toggleRail}
            label={railCollapsed ? "Expandir menu" : "Recolher menu"} icon={railCollapsed ? "›" : "‹"} />
          <span>{admin ? "Admin Serviço da Palavra" : "Serviço da Palavra"}</span><Icon name="right" /><strong>{activeLabel}</strong></div>
        <NavigationLink href="/app" className="sp-mobile-brand" onClick={closeMenu}>
          <Image src="/sentinelas-96.png" width={42} height={35} alt="" unoptimized />
          <span><small>Sentinelas da Manhã</small><strong>{admin ? "Admin Serviço da Palavra" : "Serviço da Palavra"}</strong></span>
        </NavigationLink>
        <div className="sp-topbar-actions">
          <NavigationLink href="/app/perfil" className="sp-profile-link" onClick={closeMenu}>
            <span className="sp-profile-name">{usuario?.nome}</span><span className="sp-avatar" aria-hidden="true">{initials(usuario?.nome)}</span><span className="sr-only">Abrir perfil{usuario?.nome ? ` de ${usuario.nome}` : ""}</span>
          </NavigationLink>
          <button type="button" className="sp-menu-toggle" aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={menuOpen} aria-controls="app-navigation-drawer" onClick={() => setMenuOpen(value => !value)}>
            <Icon name={menuOpen ? "close" : "menu"} />
          </button>
        </div>
      </header>
      <aside ref={drawerRef} id="app-navigation-drawer" className={`app-rail ${menuOpen ? "open" : ""}`} aria-label="Menu da aplicação">
        <button className="sp-drawer-close" type="button" aria-label="Fechar menu" onClick={closeMenu}><Icon name="close" /></button>
        <NavigationLink href="/app" className="app-rail-brand" onClick={closeMenu}>
          <Image src="/sentinelas-96.png" width={48} height={40} alt="" unoptimized />
          <span><small>Sentinelas da Manhã</small><strong>{admin ? "Admin Serviço da Palavra" : "Serviço da Palavra"}</strong></span>
        </NavigationLink>
        {navigation}
      </aside>
      {menuOpen && <button className="app-menu-backdrop" aria-label="Fechar menu" tabIndex={-1} onClick={closeMenu} />}
      <main ref={mainRef} className="app-main" id="main-content" tabIndex={-1}><div>{children}</div></main>
      <nav className="sp-bottom-nav" aria-label="Navegação rápida" hidden={menuOpen}>
        {mobileItems.map(([label, href, icon]) => {
          const active = !admin && isActivePath(pathname, href);
          return <NavigationLink key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined} onClick={closeMenu}>
            <Icon name={icon} /><span>{label}</span>
          </NavigationLink>;
        })}
      </nav>
    </div>
  );
}
