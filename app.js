// Step 2 starter frontend. Interactive search and theme controls are added in later steps.
fetch("/api/health")
  .then((response) => response.json())
  .then((status) => {
    console.info("ModFinder server status:", status);
  })
  .catch((error) => {
    console.warn("Could not reach the ModFinder backend:", error);
  });
