/* PDF.js setup */
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// Get the HTML elements we need
const fileInput = document.querySelector("#fileInput");
const previewContainer = document.querySelector("#previewContainer");
const dropZone = document.querySelector("#dropZone");
const toolOptions = document.querySelectorAll(".tool-option");

let files = [];

// Handle newly selected or dropped files
function handleFiles(selectedFiles) {
  const newFiles = Array.from(selectedFiles);

  // Keep only files that aren't already uploaded
  const uniqueFiles = newFiles.filter((newFile) => {
    return !files.some((existingFile) => {
      return (
        existingFile.name === newFile.name &&
        existingFile.size === newFile.size &&
        existingFile.lastModified === newFile.lastModified
      );
    });
  });

  // Add new files without removing previous ones
  files.push(...uniqueFiles);

  // Keep the file input updated
  const dataTransfer = new DataTransfer();

  files.forEach((file) => {
    dataTransfer.items.add(file);
  });

  fileInput.files = dataTransfer.files;

  // Create previews only for newly added files
  uniqueFiles.forEach(async (file) => {
    // Create a temporary URL for the preview
    const fileURL = URL.createObjectURL(file);

    // Create the file card
    const fileCard = document.createElement("div");
    fileCard.classList.add("file-card");

    // Create the remove button
    const removeBtn = document.createElement("button");
    removeBtn.textContent = "Remove";

    removeBtn.addEventListener("click", () => {
      // Remove this file from the array
      files = files.filter((f) => f !== file);

      // Remove its preview
      fileCard.remove();

      // Update the file input
      const dataTransfer = new DataTransfer();

      files.forEach((file) => {
        dataTransfer.items.add(file);
      });

      fileInput.files = dataTransfer.files;

      // Release the temporary URL
      URL.revokeObjectURL(fileURL);
    });

    // Show image preview
    if (file.type.startsWith("image/")) {
      const img = document.createElement("img");
      img.src = fileURL;

      fileCard.appendChild(img);
    }

    // Show PDF preview
    else if (file.type === "application/pdf") {
      const canvas = document.createElement("canvas");

      try {
        // Load the PDF
        const pdf = await pdfjsLib.getDocument(fileURL).promise;

        // Get its first page
        const page = await pdf.getPage(1);

        // Calculate thumbnail size
        const originalViewport = page.getViewport({ scale: 1 });
        const scale = 180 / originalViewport.width;
        const viewport = page.getViewport({ scale });

        // Set canvas size
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        // Draw the PDF page on the canvas
        const context = canvas.getContext("2d");

        await page.render({
          canvasContext: context,
          viewport: viewport,
        }).promise;

        fileCard.appendChild(canvas);
      } catch (error) {
        console.error("Error loading PDF:", error);
        fileCard.textContent = "Unable to preview PDF";
      }
    }

    // Add the remove button and display the card
    fileCard.appendChild(removeBtn);
    previewContainer.appendChild(fileCard);
  });

  // Allow the same file to be selected again
  fileInput.value = "";
}

// Handle tool selection
toolOptions.forEach((button) => {
  button.addEventListener("click", async () => {
    // Remove the active state from all buttons
    toolOptions.forEach((option) => {
      option.classList.remove("is-active");
    });

    // Activate the clicked button
    button.classList.add("is-active");

    // Get the selected tool name
    const selectedTool = button.dataset.tool;

    try {
      await runTool(selectedTool);
    } catch (error) {
      console.error("Tool execution error:", error);
      alert("Something went wrong while processing your files.");
    }
  });
});

// Decide which tool to execute
async function runTool(tool) {
  switch (tool) {
    case "merge":
      await mergePDFs();
      break;

    case "split":
      await splitPDF();
      break;

    case "rotate":
      await rotatePDF();
      break;

    case "images":
      await imagesToPDF();
      break;

    default:
      console.log("Unknown tool selected");
  }
}

// Merge multiple PDFs
async function mergePDFs() {
  const pdfFiles = files.filter((file) => file.type === "application/pdf");

  if (pdfFiles.length < 2) {
    alert("Please select at least two PDF files.");
    return;
  }

  // Create an empty PDF
  const mergedPDF = await PDFLib.PDFDocument.create();

  // Copy pages from each selected PDF
  for (const file of pdfFiles) {
    const fileBytes = await file.arrayBuffer();
    const pdf = await PDFLib.PDFDocument.load(fileBytes);

    const pages = await mergedPDF.copyPages(pdf, pdf.getPageIndices());

    pages.forEach((page) => {
      mergedPDF.addPage(page);
    });
  }

  const pdfBytes = await mergedPDF.save();

  downloadPDF(pdfBytes, "merged.pdf");
}

// Extract a page range from a PDF
async function splitPDF() {
  const pdfFile = files.find((file) => file.type === "application/pdf");

  if (!pdfFile) {
    alert("Please select a PDF file.");
    return;
  }

  const fileBytes = await pdfFile.arrayBuffer();
  const originalPDF = await PDFLib.PDFDocument.load(fileBytes);

  const totalPages = originalPDF.getPageCount();

  // Ask which pages to extract
  const startPage = Number(prompt(`Enter starting page (1-${totalPages}):`));

  const endPage = Number(
    prompt(`Enter ending page (${startPage}-${totalPages}):`),
  );

  // Check whether the page range is valid
  if (
    !Number.isInteger(startPage) ||
    !Number.isInteger(endPage) ||
    startPage < 1 ||
    endPage > totalPages ||
    startPage > endPage
  ) {
    alert("Invalid page range.");
    return;
  }

  // Create a new PDF with the selected pages
  const newPDF = await PDFLib.PDFDocument.create();

  const pageIndexes = [];

  for (let i = startPage - 1; i < endPage; i++) {
    pageIndexes.push(i);
  }

  const pages = await newPDF.copyPages(originalPDF, pageIndexes);

  pages.forEach((page) => {
    newPDF.addPage(page);
  });

  const pdfBytes = await newPDF.save();

  downloadPDF(pdfBytes, "split.pdf");
}

// Rotate every page of a PDF by 90 degrees
async function rotatePDF() {
  const pdfFile = files.find((file) => file.type === "application/pdf");

  if (!pdfFile) {
    alert("Please select a PDF file.");
    return;
  }

  const fileBytes = await pdfFile.arrayBuffer();
  const pdf = await PDFLib.PDFDocument.load(fileBytes);

  const pages = pdf.getPages();

  pages.forEach((page) => {
    const currentRotation = page.getRotation().angle;

    page.setRotation(PDFLib.degrees((currentRotation + 90) % 360));
  });

  const pdfBytes = await pdf.save();

  downloadPDF(pdfBytes, "rotated.pdf");
}

// Convert multiple images into one PDF
async function imagesToPDF() {
  const imageFiles = files.filter(
    (file) => file.type === "image/png" || file.type === "image/jpeg",
  );

  if (imageFiles.length === 0) {
    alert("Please select PNG or JPG images.");
    return;
  }

  // Create an empty PDF
  const pdf = await PDFLib.PDFDocument.create();

  // A4 page dimensions
  const pageWidth = 595.28;
  const pageHeight = 841.89;

  // Add each image to a separate page
  for (const file of imageFiles) {
    const imageBytes = await file.arrayBuffer();

    let embeddedImage;

    // Embed the image based on its format
    if (file.type === "image/png") {
      embeddedImage = await pdf.embedPng(imageBytes);
    } else {
      embeddedImage = await pdf.embedJpg(imageBytes);
    }

    // Create an A4 page
    const page = pdf.addPage([pageWidth, pageHeight]);

    // Scale the image to fit the page
    const scale = Math.min(
      pageWidth / embeddedImage.width,
      pageHeight / embeddedImage.height,
    );

    const scaledWidth = embeddedImage.width * scale;
    const scaledHeight = embeddedImage.height * scale;

    // Place the image in the centre
    const x = (pageWidth - scaledWidth) / 2;
    const y = (pageHeight - scaledHeight) / 2;

    page.drawImage(embeddedImage, {
      x,
      y,
      width: scaledWidth,
      height: scaledHeight,
    });
  }

  const pdfBytes = await pdf.save();

  downloadPDF(pdfBytes, "images.pdf");
}

// Download the generated PDF
function downloadPDF(pdfBytes, fileName) {
  const blob = new Blob([pdfBytes], {
    type: "application/pdf",
  });

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;

  document.body.appendChild(link);
  link.click();

  link.remove();

  // Release the download URL
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

// Allow files to be dragged into the upload section
dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
});

dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  handleFiles(event.dataTransfer.files);
});

// Handle files selected through the browse button
fileInput.addEventListener("change", (event) => {
  handleFiles(event.target.files);
});
