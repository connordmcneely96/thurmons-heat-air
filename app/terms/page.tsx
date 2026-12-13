import type { Metadata } from 'next'
import Link from 'next/link'
import { siteConfig } from '@/lib/site.config'

export const metadata: Metadata = {
    title: "Terms of Service | Thurmon's Heat & Air",
    description: "Terms of Service for Thurmon's Heat & Air: estimates, payment, warranties, the Service Efficiency Agreement, and HVAC service conditions in El Dorado and South Arkansas.",
}

const { sea } = siteConfig

export default function TermsPage() {
    return (
        <div className="min-h-screen">
            {/* Hero */}
            <section className="bg-forest-green text-white py-16">
                <div className="container mx-auto px-4 text-center">
                    <h1 className="text-4xl md:text-5xl font-bold mb-4">Terms of Service</h1>
                    <p className="text-white/80 text-lg">Effective Date: December 13, 2026</p>
                </div>
            </section>

            {/* Content */}
            <section className="py-16 bg-white">
                <div className="container mx-auto px-4">
                    <div className="max-w-3xl mx-auto">

                        <div className="bg-vibrant-gold-50 border border-vibrant-gold/30 rounded-lg p-6 mb-10">
                            <p className="text-gray-700 text-sm leading-relaxed">
                                Please read these Terms of Service before using our services. By hiring {siteConfig.name}, signing an estimate or agreement, or using our website, you agree to these terms. Questions? Call{' '}
                                <a href={`tel:${siteConfig.phoneRaw}`} className="text-forest-green underline">{siteConfig.phone}</a> or email{' '}
                                <a href={`mailto:${siteConfig.email}`} className="text-forest-green underline">{siteConfig.email}</a>.
                            </p>
                        </div>

                        <div className="prose prose-lg max-w-none text-gray-700 space-y-10">

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">1. Our Services</h2>
                                <p>
                                    {siteConfig.name} (&quot;Company,&quot; &quot;we,&quot; &quot;us,&quot; or &quot;our&quot;) is a licensed Arkansas HVAC contractor (License #{siteConfig.license}) providing heating, ventilation, and air conditioning repair, maintenance, installation, ductwork, and related services to residential and commercial customers in El Dorado and the surrounding South Arkansas area.
                                </p>
                                <p className="mt-3">
                                    The work, price, and schedule for each job are set out in a written estimate, invoice, or agreement. We may decline or stop work where conditions are unsafe, where we cannot get reasonable access to the equipment, or where payment obligations are not met.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">2. Estimates and Pricing</h2>
                                <p>
                                    Estimates are free and are based on what we can see and the information available at the time. If we find something during the job that changes the work needed, such as hidden damage, failed parts, or code issues, we will explain it and get your approval before doing work or charging for anything outside the approved estimate.
                                </p>
                                <p className="mt-3">
                                    Diagnosing a problem may require testing and partial disassembly of equipment. Repairs to older equipment can uncover additional worn or failing parts; we will tell you about them, and the decision to repair or replace is yours.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">3. Payment</h2>
                                <p>
                                    Payment is due when the work is completed unless we agree otherwise in writing. Larger jobs, such as new system installations, may require a deposit before equipment is ordered or work is scheduled. We accept {siteConfig.highlights.payments.slice(0, -1).join(', ')}, and financing.
                                </p>
                                <p className="mt-3">
                                    Invoices can be paid online through our secure checkout, which is processed by Square. Full or partial payments may be made toward an invoice online. We do not store your card number.
                                </p>
                                <p className="mt-3">
                                    Financing is offered through Synchrony and is subject to Synchrony&apos;s credit approval and its own account terms. Synchrony, not {siteConfig.name}, sets the rates, approval decisions, and repayment terms.
                                </p>
                                <p className="mt-3">
                                    If an invoice is past due, we may pause further non-emergency work on the account until it is paid.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">4. Warranties</h2>
                                <p>
                                    New equipment installations carry a 1-year labor warranty from the date of installation. Equipment and parts are covered by their manufacturers&apos; warranties under the manufacturers&apos; terms. Some manufacturer warranties require registration within a set time after installation; we can help you register.
                                </p>
                                <p className="mt-3">
                                    Warranties do not cover damage from misuse, neglect, lack of maintenance, power surges, flooding, storms or other acts of nature, pests, or work or modifications by anyone other than us. Clogged filters, dirty coils, and blocked drains are maintenance items, not warranty defects.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">5. Service Efficiency Agreement (S.E.A.)</h2>
                                <p>
                                    The Service Efficiency Agreement is our yearly maintenance plan. It includes {sea.visitsPerYear} inspections per year, one for heating and one for cooling, covering the items listed on our{' '}
                                    <Link href="/service-agreement" className="text-forest-green hover:underline">Service Efficiency Agreement page</Link>. The annual price is ${sea.firstUnitPrice} plus tax for the first unit and ${sea.additionalUnitPrice} plus tax for each additional unit.
                                </p>
                                <p className="mt-3">
                                    S.E.A. customers are not charged call-out fees or overtime rates, including on weekends and holidays. Parts, refrigerant, and repairs beyond the inspection items are not included in the annual price; we will quote them and get your approval first.
                                </p>
                                <p className="mt-3">
                                    You may sign the agreement on paper or online. When you sign online, your typed name and drawn signature are your electronic signature and have the same effect as signing a paper copy. We keep a record of the signed agreement, including the date, time, and IP address it was signed from, and email you a copy.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">6. Scheduling and Access</h2>
                                <p>
                                    We will do our best to arrive at the scheduled time, but emergencies, weather, and parts availability can cause delays. We will let you know as soon as we can and reschedule promptly. If you need to cancel or reschedule, please give us at least 24 hours&apos; notice.
                                </p>
                                <p className="mt-3">
                                    Please provide safe access to your equipment, including attics, crawl spaces, closets, and outdoor units, and secure pets before we arrive. If we cannot safely reach the equipment, we may need to reschedule.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">7. Safety Issues</h2>
                                <p>
                                    If we find a condition that we believe is unsafe, such as a cracked heat exchanger, a gas leak, a carbon monoxide risk, or a serious electrical hazard, we will tell you right away and may shut the equipment off until it is repaired. Refrigerants are handled and recovered as required by EPA regulations.
                                </p>
                                <p className="mt-3">
                                    We recommend working carbon monoxide detectors in every home with fuel-burning equipment.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">8. Property and Liability</h2>
                                <p>
                                    We are licensed and insured. If our work damages your property, let us know promptly and we will work with you to make it right.
                                </p>
                                <p className="mt-3">
                                    We are not responsible for pre-existing conditions we did not cause, including existing damage to ductwork, wiring, framing, drywall, or ceilings; mold or moisture problems already present; or equipment failures that were not part of our work. Older ductwork, insulation, and drywall may be fragile and can be disturbed by normal access to equipment.
                                </p>
                                <p className="mt-3">
                                    To the extent permitted by law, our total liability for any claim arising from a job is limited to the amount you paid for that job, and we are not liable for indirect or consequential damages such as lost use or spoiled goods. Nothing in these terms limits any rights you have that cannot be limited under Arkansas law.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">9. Website and Customer Portal</h2>
                                <p>
                                    Our website and customer portal let you request estimates, view and accept quotes, track projects, and pay invoices. You are responsible for keeping your portal password private. Please do not use the site for any unlawful purpose or try to access accounts or areas that are not yours.
                                </p>
                                <p className="mt-3">
                                    Content on this website, including text and photos, belongs to {siteConfig.name} and may not be copied without written permission. See our{' '}
                                    <Link href="/privacy" className="text-forest-green hover:underline">Privacy Policy</Link> for how we handle your information.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">10. Governing Law</h2>
                                <p>
                                    These terms are governed by the laws of the State of Arkansas. Any dispute will be handled in the state courts serving Union County, Arkansas, unless the law requires otherwise.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">11. Changes to These Terms</h2>
                                <p>
                                    We may update these terms from time to time. Changes will be posted here with a new effective date. The terms in effect when you sign an estimate or agreement apply to that work.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-bold text-gray-900 mb-4">12. Contact Us</h2>
                                <p>If you have questions about these terms, please contact us:</p>
                                <div className="mt-4 bg-gray-50 rounded-lg p-6 not-prose">
                                    <p className="font-bold text-gray-900 mb-2">{siteConfig.name}</p>
                                    <p className="text-gray-700">{siteConfig.address.full}</p>
                                    <p className="text-gray-700">
                                        Phone:{' '}
                                        <a href={`tel:${siteConfig.phoneRaw}`} className="text-forest-green hover:underline">{siteConfig.phone}</a>
                                    </p>
                                    <p className="text-gray-700">
                                        Email:{' '}
                                        <a href={`mailto:${siteConfig.email}`} className="text-forest-green hover:underline">{siteConfig.email}</a>
                                    </p>
                                    <p className="text-gray-700">Arkansas HVAC License #{siteConfig.license}</p>
                                </div>
                            </section>

                        </div>

                        <div className="mt-12 pt-8 border-t border-gray-200 flex flex-wrap gap-4 text-sm text-gray-500">
                            <Link href="/privacy" className="text-forest-green hover:underline">Privacy Policy</Link>
                            <Link href="/service-agreement" className="text-forest-green hover:underline">Service Efficiency Agreement</Link>
                            <Link href="/sitemap" className="text-forest-green hover:underline">Sitemap</Link>
                            <Link href="/contact" className="text-forest-green hover:underline">Contact Us</Link>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    )
}
