import { container } from "../../infrastructure/composition/container.ts"
import { useCatalog } from "../catalog/catalog-context.ts"
import { CustomerProfileForm } from "../crm/CustomerProfileForm.tsx"

export function CrmSurveyPage() {
  useCatalog()
  const categories = container.listCategories()

  return (
    <div className="crm-survey-page">
      <header className="crm-survey-hero">
        <span className="crm-survey-badge">CRM · Recomendador Inteligente</span>
        <h1>Cuéntanos qué te gusta en NaNa Store</h1>
        <p>
          Tus respuestas se guardan en nuestra base de datos para entrenar el modelo KNN y mejorar
          las recomendaciones de productos para cada cliente.
        </p>
      </header>

      <section className="crm-survey-card">
        <CustomerProfileForm
          categories={categories}
          title="Encuesta rápida de preferencias"
          subtitle="Toma menos de 20 segundos. El campo de nombre es opcional."
          submitLabel="Enviar respuesta"
        />
      </section>
    </div>
  )
}
