(function () {
  const configNode = document.getElementById("auxi-config");
  if (!configNode) return;
  const config = JSON.parse(configNode.textContent);
  const contact = config.contact || "contact.auxiemploi@gmail.com";
  const forms = document.querySelectorAll("form[data-static-form]");
  if (!forms.length) return;

  function fieldError(input, message) {
    input.setAttribute("aria-invalid", "true");
    const note = document.createElement("p");
    note.className = "field-error";
    note.textContent = message;
    input.insertAdjacentElement("afterend", note);
    return false;
  }

  function clear(form) {
    form.querySelectorAll(".field-error").forEach((node) => node.remove());
    form.querySelectorAll(".banner").forEach((node) => node.remove());
    form.querySelectorAll("[aria-invalid]").forEach((node) => node.removeAttribute("aria-invalid"));
  }

  function emailOk(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
  }

  function value(form, name) {
    const field = form.elements[name];
    return field ? String(field.value || "").trim() : "";
  }

  function validate(form) {
    clear(form);
    let ok = true;
    const fail = (name, message) => {
      const field = form.elements[name];
      if (field) fieldError(field, message);
      ok = false;
    };
    if (form.id === "alerte") {
      if (!emailOk(value(form, "email"))) fail("email", "L'adresse e-mail n'est pas valide.");
      if (!value(form, "departement")) fail("departement", "Choisissez un département.");
      return ok;
    }
    if (form.id === "demande-donnees") {
      if (!emailOk(value(form, "email"))) fail("email", "L'adresse e-mail n'est pas valide.");
      if (value(form, "message").length < 10) fail("message", "Écrivez votre demande en quelques mots.");
      return ok;
    }
    if (value(form, "structure").length < 2) fail("structure", "Indiquez le nom de la structure.");
    if (!value(form, "structureType")) fail("structureType", "Choisissez le type de structure.");
    if (!emailOk(value(form, "email"))) fail("email", "L'adresse e-mail n'est pas valide.");
    const phone = value(form, "phone");
    if (phone && !/^[0-9+().\s-]{8,30}$/.test(phone)) fail("phone", "Le téléphone n'est pas lisible.");
    if (value(form, "title").length < 3) fail("title", "Indiquez l'intitulé du poste.");
    if (value(form, "city").length < 2) fail("city", "Indiquez la ville.");
    if (!value(form, "departmentCode")) fail("departmentCode", "Choisissez un département.");
    if (!["plein", "partiel", "etudiant"].includes(value(form, "time"))) fail("time", "Indiquez le temps de travail.");
    const link = value(form, "applyUrl");
    if (link && !/^https?:\/\//i.test(link)) fail("applyUrl", "Le lien doit commencer par https:// ou http://.");
    if (value(form, "description").length < 20) fail("description", "Décrivez le poste en quelques mots (20 caractères au moins).");
    return ok;
  }

  function honeypot(form) {
    return ["site_web", "societe_web", "website"].some((name) => value(form, name));
  }

  function lines(form) {
    const labels = {
      structure: "Structure",
      structureType: "Type",
      email: "E-mail",
      phone: "Téléphone",
      title: "Intitulé",
      city: "Ville",
      departmentCode: "Département",
      departement: "Département",
      time: "Temps",
      contract: "Contrat",
      applyUrl: "Lien",
      description: "Texte",
      message: "Message",
    };
    return [...form.elements]
      .filter((field) => field.name && !["site_web", "societe_web", "website"].includes(field.name))
      .map((field) => {
        const label = labels[field.name] || field.name;
        return label + " : " + String(field.value || "").trim();
      });
  }

  function subject(form) {
    if (form.id === "alerte") return "Alerte AuxiEmploi";
    if (form.id === "demande-donnees") return "Demande de données AuxiEmploi";
    return "Offre employeur AuxiEmploi";
  }

  function successText(form) {
    if (form.id === "alerte") {
      return "La demande est prête. Les e-mails automatiques ne partent pas encore : envoyez le message si vous voulez être recontacté. Le flux RSS est déjà à jour.";
    }
    if (form.id === "demande-donnees") {
      return "La demande est prête à être envoyée. Elle n'est pas enregistrée sur ce site.";
    }
    return "Le message est prêt. L'annonce n'est pas mise en ligne automatiquement, et aucun paiement n'est demandé.";
  }

  function showSuccess(form, href) {
    const box = document.createElement("section");
    box.className = "panel";
    box.setAttribute("role", "status");
    const title = document.createElement("h2");
    title.textContent = "Message prêt";
    const text = document.createElement("p");
    text.textContent = successText(form);
    box.append(title, text);
    if (href) {
      const link = document.createElement("a");
      link.className = "btn";
      link.href = href;
      link.textContent = "Ouvrir le message dans la messagerie";
      box.append(link);
    }
    form.hidden = true;
    form.insertAdjacentElement("afterend", box);
  }

  forms.forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!validate(form)) {
        const banner = document.createElement("div");
        banner.className = "banner";
        banner.setAttribute("role", "alert");
        const paragraph = document.createElement("p");
        paragraph.textContent = "Il manque une information, ou une information n'est pas utilisable.";
        banner.append(paragraph);
        form.prepend(banner);
        return;
      }
      if (honeypot(form)) {
        showSuccess(form, "");
        return;
      }
      if (form.dataset.formMode === "endpoint") {
        HTMLFormElement.prototype.submit.call(form);
        return;
      }
      const body = lines(form).join("\n");
      const href = "mailto:" + contact + "?subject=" + encodeURIComponent(subject(form)) + "&body=" + encodeURIComponent(body);
      showSuccess(form, href);
    });
  });
})();
