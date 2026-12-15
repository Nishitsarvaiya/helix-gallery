<template>
  <div class="app">
    <!--
      The canvas lives OUTSIDE <NuxtPage>. This is the single most important
      architectural decision for performance: the WebGL context, compiled shaders
      and uploaded textures are created ONCE and survive every route change.
      Pages only toggle its visibility and pause/resume its loop.
      ClientOnly because WebGL has no server render.
    -->
    <ClientOnly>
      <ExperienceCanvas />
    </ClientOnly>

    <SiteChrome />

    <NuxtPage />

    <CartoonCursor />
  </div>
</template>
