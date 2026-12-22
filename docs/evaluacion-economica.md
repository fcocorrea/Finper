# Evaluación económica de Finper

**Fecha:** 22 de diciembre de 2026

**Pregunta:** ¿cuánto habría que cobrar, como mínimo, para que la utilidad de comercializar Finper sea cero?

## Conclusión

- **Con unos 50 clientes pagados, el precio mínimo es de aproximadamente $3.000 al mes, IVA incluido.** No hay un mínimo único: casi todos los costos son fijos, así que depende de cuántos clientes paguen.
- **A $4.990 al mes, un precio habitual en el mercado, se necesitan unos 31 clientes** para cubrir los costos.
- **El riesgo financiero es bajo y el comercial es alto.** Lo difícil no es cubrir unos $120.000 mensuales, sino conseguir y retener clientes.
- **Recomendación:** medir la demanda antes de invertir en la versión comercial completa.

Estas cifras no incluyen el tiempo del fundador ni publicidad, salvo donde se indica. Tampoco incluyen el trabajo inicial para dejar la app lista para vender.

## Costos fijos mensuales

Montos en pesos chilenos, netos de IVA. Se supone que el IVA de los gastos se recupera como crédito fiscal.

| Ítem | Monto | Origen del dato |
|---|---:|---|
| Supabase Pro | $25.500 | US$25 a $1.020 por dólar (observado del 18-12-2026: $1.012,70) [1] [2] |
| Contador | $54.000 | Plan "desde" de Contable.app [3] |
| Declaración anual de renta | $16.700 | Desde $200.000 al año ÷ 12 [3] |
| Términos y privacidad | $16.700 | Supuesto: $400.000 repartidos en 24 meses |
| Patente municipal | $6.000 | Estimación: cerca de 1 UTM al año |
| Dominio | $1.000 | Estimación: cerca de $12.000 al año |
| Hosting y correo | $0 | Planes gratuitos; el correo cubre 3.000 envíos al mes [4] |
| **Total** | **≈ $120.000** | |

### Escenarios

| Escenario | Costo mensual | Qué supone |
|---|---:|---|
| Austero | $50.000 | El fundador lleva la contabilidad y la declaración de renta |
| **Base** | **$120.000** | Los costos de la tabla anterior |
| Con tiempo del fundador | $270.000 | Base más 10 horas al mes a $15.000 |

## Ingreso neto por cliente

De cada $4.990 cobrados quedan unos **$3.970 (79,5 %)**:

| Concepto | Monto |
|---|---:|
| Precio cobrado | $4.990 |
| IVA (19 %) | −$797 |
| Comisión de pago (4,49 %) | −$224 |
| **Ingreso neto** | **$3.969** |

- La comisión de 4,49 % es la tarifa más alta encontrada en Mercado Pago [5]. Otras páginas indican entre 2,89 % y 3,19 % más IVA [6].
- El costo de infraestructura por cliente se considera cero, porque Supabase Pro incluye holgura para varios miles de usuarios.
- Con utilidad cero no hay impuesto a la renta.

## Precio mínimo según clientes pagados

`Precio mínimo = costos fijos ÷ (0,795 × clientes pagados)`

Precios mensuales con IVA incluido.

| Clientes | Austero | **Base** | Con tiempo del fundador |
|---:|---:|---:|---:|
| 10 | $6.290 | **$15.090** | $33.940 |
| 25 | $2.510 | **$6.030** | $13.580 |
| 50 | $1.260 | **$3.020** | $6.790 |
| 100 | $630 | **$1.510** | $3.390 |
| 200 | $310 | **$750** | $1.700 |

## Clientes necesarios según precio

| Precio mensual | Austero | **Base** | Con tiempo del fundador |
|---:|---:|---:|---:|
| $2.990 | 22 | **51** | 114 |
| $3.990 | 16 | **38** | 86 |
| $4.990 | 13 | **31** | 69 |
| $6.990 | 9 | **22** | 49 |

## Precios de referencia en Chile

| App | Precio mensual | Precio anual |
|---|---:|---:|
| Kane [7] | $3.990 | $39.990 |
| SaveMoney [8] | $4.990 | $39.990 |
| Gastto [9] | $4.990 | No encontrado |
| Kuanto [10] | $4.990 de lanzamiento, $6.990 normal | No encontrado |

## Riesgo comercial

Las tasas siguientes son promedios globales de apps móviles, no de finanzas personales en Chile. Sirven solo como orden de magnitud.

- **Retención:** cerca del 9,5 % de los clientes con plan mensual sigue después de un año [11]. Equivale a perder alrededor del 18 % cada mes.
- **Reposición:** mantener 31 clientes exige unos 6 nuevos al mes. Con una conversión de 2,1 % [12], son unos 260 registros mensuales.
- **Publicidad:** a $4.990, un cliente deja unos $22.000 durante toda su permanencia. Gastar más que eso en captarlo genera pérdida.

### Resultado con 100 clientes a $4.990

| Concepto | Monto mensual |
|---|---:|
| Ingreso neto | $397.000 |
| Costos fijos | −$120.000 |
| **Resultado antes de renta** | **$277.000** |
| Tiempo del fundador | −$150.000 |
| **Resultado después del tiempo del fundador** | **$127.000** |

## Recomendación

1. Usar como precio objetivo **$4.990 al mes**, con un plan anual cercano a **$39.990** para reducir las cancelaciones.
2. Publicar una página con el precio y medir el interés antes de desarrollar la versión comercial completa.
3. Avanzar si al menos **30 personas** se comprometen a pagar, cifra cercana al punto de equilibrio del escenario base.

## Datos por confirmar

- Comisión exacta por cobros de suscripción en Mercado Pago o Flow.
- Tipo de empresa, tratamiento del IVA y monto de la patente, con un contador.
- Horas mensuales y valor hora del fundador: es el supuesto que más cambia el resultado.

## Fuentes

1. [Precios de Supabase](https://supabase.com/pricing)
2. [Dólar observado, Banco Central de Chile](https://si3.bcentral.cl/siete/ES/Siete/Cuadro/CAP_TIPO_CAMBIO/MN_TIPO_CAMBIO4/DOLAR_OBS_ADO?idSerie=F073.TCO.PRE.Z.D)
3. [Contabilidad para pymes, Contable.app](https://contable.app/contabilidad-pymes)
4. [Precios de Resend](https://resend.com/pricing)
5. [Costos por recibir pagos, Mercado Pago](https://www.mercadopago.cl/ayuda/costos-comision-recibir-pagos_2002)
6. [Link de pago, Mercado Pago](https://www.mercadopago.cl/herramientas-para-vender/link-de-pago)
7. [Kane](https://kaneapp.cl/)
8. [SaveMoney](https://savemoney.cl/)
9. [Gastto](https://gastto.cl/)
10. [Kuanto, Startups Latam](https://startupslatam.com/kuanto-busca-convertirse-en-la-app-de-finanzas-personales-lider-en-chile-y-superar-los-5-000-usuarios/)
11. [Retención de apps de suscripción, TechCrunch](https://techcrunch.com/2026/03/10/ai-powered-apps-struggle-with-long-term-retention-new-report-shows/?type=AI)
12. [Conversión de apps de suscripción 2026, RevenueCat](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026)
