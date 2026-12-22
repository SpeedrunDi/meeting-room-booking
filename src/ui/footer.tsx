import styles from './footer.module.css';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <p>Демо: бронирование переговорной комнаты</p>
      <a
        className={styles.badge}
        href="https://speedrunby.pages.dev/"
        target="_blank"
        rel="noopener"
      >
        <img
          src={`${import.meta.env.BASE_URL}claude-architect-pro-112.webp`}
          alt=""
          width="40"
          height="40"
          loading="lazy"
          decoding="async"
        />
        <span className={styles.text}>
          <span>Разработано</span>
          <span>Аманкелди Кыдыралиев</span>
          <span className={styles.small}>Claude Certified Architect – Professional</span>
        </span>
      </a>
    </footer>
  );
}
