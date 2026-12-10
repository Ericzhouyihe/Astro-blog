export interface UIStrings {
  nav: {
    home: string;
    posts: string;
    categories: string;
    series: string;
    tags: string;
    about: string;
    archives: string;
    search: string;
  };
  post: {
    publishedAt: string;
    updatedAt: string;
    sharePostIntro: string;
    sharePostOn: string;
    sharePostViaEmail: string;
    tagLabel: string;
    backToTop: string;
    /** Optional until v8, so older locale files still type-check. */
    tableOfContents?: string;
    goBack: string;
    editPage: string;
    previousPost: string;
    previousChapter: string;
    nextChapter: string;
    nextPost: string;
    copy: string;
    copied: string;
    zoomImage: string;
    imagePreview: string;
    closePreview: string;
  };
  pagination: {
    prev: string;
    next: string;
    page: string;
  };
  home: {
    socialLinks: string;
    featured: string;
    recentPosts: string;
    archiveLink: string;
    allPosts: string;
    rss: string;
  };
  footer: {
    copyright: string;
    allRightsReserved: string;
  };
  pages: {
    tagTitle: string;
    tagDesc: string;

    allTags: string;
    tagCountDesc: string;
    noteCount: string;
    allCategories: string;
    categoriesDesc: string;
    categoryCountDesc: string;
    tagsTitle: string;
    tagsDesc: string;

    postsTitle: string;
    postsDesc: string;

    archivesTitle: string;
    archivesDesc: string;

    searchTitle: string;
    searchDesc: string;
    searchDev: string;
  };
  a11y: {
    skipToContent: string;
    /** Optional until v8, so older locale files still type-check. */
    skipTableOfContents?: string;
    openMenu: string;
    closeMenu: string;
    toggleTheme: string;
    searchPlaceholder: string;
    noResults: string;
    goToPreviousPage: string;
    goToNextPage: string;
    breadcrumb: string;
    pagination: string;
    profile: string;
    email: string;
  };
  notFound: {
    title: string;
    message: string;
    goHome: string;
  };
}
